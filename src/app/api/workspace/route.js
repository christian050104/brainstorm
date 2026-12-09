import { NextResponse } from 'next/server';
import { readOrInitWorkspace, saveWorkspaceToDisk } from '../../../domain/workspaceStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const workspace = await readOrInitWorkspace();
    return NextResponse.json({ ok: true, workspace });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Gagal membaca data workspace.' },
      { status: 500 }
    );
  }
}

export async function PUT(request) {
  try {
    const body = await request.json();
    const candidate = body?.workspace || body;
    const saved = await saveWorkspaceToDisk(candidate, body.expectedRevision);
    return NextResponse.json({ ok: true, savedAt: saved.updatedOnServerAt });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Data workspace tidak valid.' },
      { status: err.status || 400 }
    );
  }
}
