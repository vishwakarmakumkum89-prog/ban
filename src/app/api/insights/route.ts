import { loadArtifact } from "@/lib/artifacts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ ok: true, data: await loadArtifact("insights.json") }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false, error: "Fraud intelligence artifacts are unavailable." }, { status: 500 });
  }
}