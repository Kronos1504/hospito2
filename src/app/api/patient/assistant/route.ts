import { NextResponse } from "next/server";
import { z } from "zod";
import { respond } from "@/lib/patient/assistant";
import { aiAssist, aiConfigured } from "@/lib/patient/ai";
import type { AssistantState } from "@/lib/patient/types";

/**
 * Conversational intake turn for the patient assistant.
 *
 * The deterministic engine runs first and decides safety, facts, urgency and
 * whether the summary is ready. When GROQ_API_KEY is set, Groq writes the
 * reply in the patient's language and picks the next question from the allowed
 * set. Without a key (or on any AI failure) the rule-based reply is returned.
 */

const bodySchema = z.object({
  message: z.string().trim().min(1).max(1200),
  state: z
    .object({
      stage: z.enum(["greeting", "intake", "summary"]),
      lang: z.enum(["en", "hi", "mr"]),
      facts: z.record(z.string(), z.unknown()),
      asked: z.array(z.string()).max(40),
      pending: z.string().nullable(),
      messages: z
        .array(
          z.object({
            id: z.string().max(100),
            role: z.enum(["assistant", "patient"]),
            text: z.string().max(2000),
            at: z.number(),
            kind: z.enum(["text", "summary", "location"]).optional(),
          }),
        )
        .max(80),
      summary: z.record(z.string(), z.unknown()).nullable(),
      escalation: z.boolean(),
    })
    .passthrough(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid assistant request" }, { status: 400 });
  }
  const prev = parsed.data.state as unknown as AssistantState;
  const message = parsed.data.message;

  let deterministic: AssistantState;
  try {
    deterministic = respond(prev, message);
  } catch {
    return NextResponse.json({ error: "Could not process the message" }, { status: 400 });
  }

  const result = await aiAssist(prev, message, deterministic);
  return NextResponse.json(
    {
      state: result.state,
      ai: result.ai,
      model: result.model,
      aiConfigured: aiConfigured(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
