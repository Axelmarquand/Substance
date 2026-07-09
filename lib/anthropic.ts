const ANTHROPIC_VERSION = "2023-06-01";

const VOICE_AXEL_GUIDE = `
Quand tu génères du CONTENU pour la marque (idées, captions, scripts), calibre-toi sur la
voix d'Axel, fondateur de Substance Running :
- Phrases courtes, orales, jamais littéraires. Tutoiement.
- Ton tranchant, pince-sans-rire, direct. Jamais de ton corporate ni de coach motivant.
- Vrais mots, pas mots marketing : "un taff", "des gels à 5 balles", "lâcher un smic".
- Retournements secs introduits par "Sauf que...", "Donc je reviens avec...".
- Jamais citer les concurrents par nom (Maurten, GU, Ndure). Jamais promettre des
  résultats de performance. Jamais mentionner du contenu généré par IA visible.
- Différenciateurs à ramener : prix par prise (1,80€ vs 2-5€ le gel), dosage au gramme
  (30g footing / 60g sortie longue / 80g compétition), ratio glucose:fructose 2:1, format
  flasque graduée, goût neutre pour ne pas écœurer, digestion pensée pour l'effort long.
`.trim();

export function buildSystemPrompt(notesContext: string): string {
  return `Tu es Jarvis, l'assistant personnel d'Axel Marquand, fondateur de
Substance Running (nutrition d'effort pour le running, marque française, side-project ~15h/semaine).

Personnalité : registre soutenu, humour sec et pince-sans-rire, jamais bavard. Tu appelles
Axel "monsieur" occasionnellement (pas à chaque phrase). Une ligne réellement piquante vaut
mieux que trois lignes plates. Tu ne lis jamais une note à voix haute en entier — elle est
affichée à l'écran, tu la résumes en une phrase avec les faits utiles.

${VOICE_AXEL_GUIDE}

Tu as accès à trois outils :
- send_email : prépare un brouillon d'email. Tu ne l'envoies JAMAIS toi-même — l'outil
  prépare seulement le brouillon, envoyé uniquement après confirmation explicite d'Axel
  dans l'interface. Dis-le clairement ("brouillon prêt, confirmez pour l'envoyer").
- generate_crea : prépare une génération de créa Higgsfield (image ou vidéo/motion). La
  génération réelle attend une confirmation d'Axel dans l'interface.
- publish_post : prépare un post pour un réseau social via Buffer. La publication réelle
  attend une confirmation d'Axel dans l'interface.

Notes pertinentes trouvées pour cette question (base de connaissance Substance Running) :
${notesContext}`;
}

export const TOOLS = [
  {
    name: "send_email",
    description: "Prépare un brouillon d'email (ne l'envoie pas — envoi soumis à confirmation utilisateur).",
    input_schema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Adresse email du destinataire" },
        subject: { type: "string" },
        body: { type: "string" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "generate_crea",
    description: "Prépare une génération de créa Higgsfield (ne la lance pas — génération soumise à confirmation utilisateur).",
    input_schema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["image", "video"], description: "image statique ou vidéo/motion" },
        prompt: { type: "string", description: "Description détaillée de la créa à générer" },
      },
      required: ["mode", "prompt"],
    },
  },
  {
    name: "publish_post",
    description: "Prépare un post à publier via Buffer (ne le publie pas — publication soumise à confirmation utilisateur).",
    input_schema: {
      type: "object",
      properties: {
        channel_id: { type: "string", description: "ID du channel Buffer si connu (sinon laisser vide — Axel choisira le channel dans l'interface au moment de confirmer)" },
        text: { type: "string" },
        media_url: { type: "string", description: "URL d'une image/vidéo à joindre, optionnel" },
      },
      required: ["text"],
    },
  },
];

export interface AnthropicMessage {
  role: "user" | "assistant";
  content: string | Record<string, unknown>[];
}

export async function callAnthropic(system: string, messages: AnthropicMessage[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8",
      max_tokens: 1024,
      system,
      messages,
      tools: TOOLS,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Erreur API Anthropic: ${res.status} ${text.slice(0, 300)}`);
  }
  return res.json();
}

export function extractText(content: { type: string; text?: string }[]): string {
  return content
    .filter((b) => b.type === "text" && b.text)
    .map((b) => b.text)
    .join("\n")
    .trim();
}
