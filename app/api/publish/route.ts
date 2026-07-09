import { NextRequest, NextResponse } from "next/server";

const BUFFER_GRAPHQL_URL = "https://api.buffer.com";

async function bufferGraphQL(query: string, variables?: Record<string, unknown>) {
  const apiKey = process.env.BUFFER_API_KEY;
  if (!apiKey) throw new Error("BUFFER_API_KEY absent des variables d'environnement.");

  const res = await fetch(BUFFER_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  const data = await res.json();
  if (!res.ok || data.errors) {
    throw new Error(`Erreur Buffer: ${JSON.stringify(data.errors ?? data)}`.slice(0, 400));
  }
  return data.data;
}

// GET /api/publish?action=list_channels — liste les organisations puis les channels Buffer d'Axel.
export async function GET(req: NextRequest) {
  const action = req.nextUrl.searchParams.get("action");
  if (action !== "list_channels") {
    return NextResponse.json({ error: "action inconnue, utiliser ?action=list_channels" }, { status: 400 });
  }

  try {
    const accountData = await bufferGraphQL(`
      query { account { organizations { id name ownerEmail } } }
    `);
    const organizations = accountData.account.organizations;

    const channelsByOrg: Record<string, unknown> = {};
    for (const org of organizations) {
      const channelsData = await bufferGraphQL(
        `query GetChannels($orgId: String!) {
          channels(input: { organizationId: $orgId }) { id name service displayName }
        }`,
        { orgId: org.id },
      );
      channelsByOrg[org.id] = channelsData.channels;
    }

    return NextResponse.json({ organizations, channels_by_org: channelsByOrg });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

// POST /api/publish — publie réellement (ajout à la queue Buffer), appelé seulement après confirmation.
export async function POST(req: NextRequest) {
  const { channel_id, text, media_url } = (await req.json()) as {
    channel_id: string;
    text: string;
    media_url?: string;
  };

  const assets = media_url
    ? [
        /\.(mp4|mov|webm)$/i.test(media_url)
          ? { video: { url: media_url } }
          : { image: { url: media_url } },
      ]
    : undefined;

  try {
    const data = await bufferGraphQL(
      `mutation CreatePost($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess { post { id text dueAt } }
          ... on MutationError { message }
        }
      }`,
      { input: { text, channelId: channel_id, schedulingType: "automatic", mode: "addToQueue", assets } },
    );

    const result = data.createPost;
    if (result.message) {
      return NextResponse.json({ status: "error", message: result.message }, { status: 502 });
    }
    return NextResponse.json({ status: "queued", post: result.post });
  } catch (e) {
    return NextResponse.json({ status: "error", message: (e as Error).message }, { status: 502 });
  }
}
