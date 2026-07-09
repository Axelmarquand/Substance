import { NextRequest, NextResponse } from "next/server";
import { loadNotes, topNotes, notesContextBlock } from "@/lib/notes";
import { buildSystemPrompt, callAnthropic, extractText, AnthropicMessage } from "@/lib/anthropic";

interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  const { message, history = [] } = (await req.json()) as {
    message: string;
    history: AnthropicMessage[];
  };

  const notes = await loadNotes();
  const relevant = topNotes(message, notes);
  const system = buildSystemPrompt(notesContextBlock(relevant));

  const messages: AnthropicMessage[] = [...history, { role: "user", content: message }];

  let data;
  try {
    data = await callAnthropic(system, messages);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }

  const content = data.content as { type: string; text?: string }[];
  let answer = extractText(content);
  let pendingAction: Record<string, unknown> | null = null;

  if (data.stop_reason === "tool_use") {
    const toolUseBlocks = content.filter((b): b is ToolUseBlock => b.type === "tool_use");
    messages.push({ role: "assistant", content });

    const toolResults = toolUseBlocks.map((block) => {
      const actionId = crypto.randomUUID();
      let resultText: string;
      if (block.name === "send_email") {
        pendingAction = { id: actionId, type: "email", ...block.input };
        resultText = "Brouillon préparé. En attente de confirmation d'Axel dans l'interface — pas encore envoyé.";
      } else if (block.name === "generate_crea") {
        pendingAction = { id: actionId, type: "crea", ...block.input };
        resultText = "Génération préparée. En attente de confirmation d'Axel dans l'interface — pas encore lancée.";
      } else if (block.name === "publish_post") {
        pendingAction = { id: actionId, type: "publish", ...block.input };
        resultText = "Post préparé. En attente de confirmation d'Axel dans l'interface — pas encore publié.";
      } else {
        resultText = "Outil inconnu.";
      }
      return { type: "tool_result", tool_use_id: block.id, content: resultText };
    });

    messages.push({ role: "user", content: toolResults });

    try {
      const followup = await callAnthropic(system, messages);
      const followupContent = followup.content as { type: string; text?: string }[];
      answer = extractText(followupContent) || answer;
      messages.push({ role: "assistant", content: followupContent });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 502 });
    }
  } else {
    messages.push({ role: "assistant", content });
  }

  return NextResponse.json({
    answer: answer || "…",
    notes_used: relevant.map((n) => n.title),
    pending_action: pendingAction,
    history: messages,
  });
}
