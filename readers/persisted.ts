// The wire types mirror the host contract structurally; the package has no host imports.
interface Dependency {
  readonly relativePath: string;
  readonly sha256: string;
}

interface ReaderInput {
  readonly readerContractMajor: 1;
  readonly project: { readonly workspaceId: string; readonly projectInstanceId: string };
  readonly kind: string;
  readonly providerId: string;
  readonly dataFormatVersion: string;
  readonly files: readonly (Dependency & { readonly content: string })[];
  readonly cursor?: string;
}

type Hint = string | number;
interface ObjectSummary {
  readonly locator: ReaderInput['project'] & {
    readonly scope: 'project';
    readonly version: 1;
    readonly providerId: string;
    readonly kind: string;
    readonly objectKey: string;
    readonly hints: Readonly<Record<string, Hint>>;
  };
  readonly title: string;
  readonly summary?: string;
}

interface ReaderOutput {
  readonly summaries: readonly ObjectSummary[];
  readonly dependencies: readonly Dependency[];
  readonly nextCursor?: string;
  readonly partialReasons?: readonly string[];
}

class ReaderFailure extends Error {
  readonly name = 'OfflineReaderFailure';
  constructor(readonly code: 'invalidCursor' | 'invalidProjection' | 'unsupportedInput' | 'outputLimit') { super(code); }
}

const dataFormatVersions = ['medot-json.v1', 'medot.standard-json.v1'];
const encoder = new TextEncoder();
const bytes = (value: unknown): number => encoder.encode(JSON.stringify(value)).byteLength;
const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const token = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && !value.includes('\0');

function decode(file: ReaderInput['files'][number]): unknown {
  try { return JSON.parse(file.content); }
  catch { throw new ReaderFailure('invalidProjection'); }
}

function document(file: ReaderInput['files'][number]): Record<string, unknown> {
  const value = record(decode(file));
  if (!value) throw new ReaderFailure('invalidProjection');
  return value;
}

function title(value: unknown, fallback: string): string {
  // Recheck the excerpt because a name can begin with >160 whitespace characters.
  const excerpt = token(value) ? value.trim().slice(0, 160) : '';
  return excerpt || fallback.trim().slice(0, 160) || 'Untitled';
}

function excerpt(value: string): string {
  return value.length > 512 ? value.slice(0, 511) + '…' : value;
}

async function snapshotKey(input: ReaderInput, dependencies: readonly Dependency[]): Promise<string> {
  const binding = [input.readerContractMajor, input.project.workspaceId, input.project.projectInstanceId,
    input.providerId, input.kind, input.dataFormatVersion, dependencies];
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(binding)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Read only supplied saved snapshots, in stable path order. */
export async function read(input: ReaderInput): Promise<ReaderOutput> {
  if (input.readerContractMajor !== 1 || !dataFormatVersions.includes(input.dataFormatVersion)
    || !['map', 'event', 'database', 'text'].includes(input.kind)) throw new ReaderFailure('unsupportedInput');
  const files = [...input.files].sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0);
  const dependencies = files.map(({ relativePath, sha256 }) => ({ relativePath, sha256 }));
  const binding = await snapshotKey(input, dependencies);
  let offset = 0;
  if (input.cursor !== undefined) {
    const cursor = /^v1\.([a-f0-9]{64})\.([1-9][0-9]*)$/u.exec(input.cursor);
    if (!cursor || cursor[1] !== binding || !Number.isSafeInteger(Number(cursor[2]))) throw new ReaderFailure('invalidCursor');
    offset = Number(cursor[2]);
  }
  const summaries: ObjectSummary[] = [];
  const output = { summaries, dependencies };
  // Reserve the largest encoded cursor before appending, including its JSON field punctuation.
  const cursorAt = (next: number): string => `v1.${binding}.${next}`;
  let size = bytes({ ...output, nextCursor: cursorAt(Number.MAX_SAFE_INTEGER) });
  if (size > 64 * 1024) throw new ReaderFailure('outputLimit');
  let index = 0;
  const seen = new Set<string>();
  for (const summary of projectObjects(input, files)) {
    if (seen.has(summary.locator.objectKey)) throw new ReaderFailure('invalidProjection');
    seen.add(summary.locator.objectKey);
    if (index++ < offset) continue;
    const entrySize = bytes(summary) + (summaries.length ? 1 : 0);
    if (summaries.length === 50 || size + entrySize > 64 * 1024) {
      if (!summaries.length) throw new ReaderFailure('outputLimit');
      return { ...output, nextCursor: cursorAt(index - 1) };
    }
    size += entrySize;
    summaries.push(summary);
  }
  if (offset > 0 && !summaries.length) throw new ReaderFailure('invalidCursor');
  return output;
}

function* projectObjects(input: ReaderInput, files: ReaderInput['files']): Generator<ObjectSummary> {
  const manifest = input.kind === 'map' ? files.find(file => file.relativePath === 'editor_project.json') : undefined;
  const persistedMapIds = manifest ? document(manifest).persistedMapIds : undefined;
  const mapIds = persistedMapIds === undefined ? undefined : savedIds(persistedMapIds);
  const tombstone = input.kind === 'event' || input.kind === 'text'
    ? files.find(file => file.relativePath === '.medot/events-deleted.json') : undefined;
  const deleted = tombstone ? savedIds(decode(tombstone)) : new Set<string>();
  for (const file of files) {
    const path = file.relativePath;
    const object = (objectKey: string, label: unknown, hint: Readonly<Record<string, Hint>>, summary?: string, fallback = objectKey): ObjectSummary => ({
      locator: { ...input.project, version: 1, scope: 'project', providerId: input.providerId, kind: input.kind,
        objectKey, hints: { relativePath: path, ...hint } },
      title: title(label, fallback),
      ...(summary === undefined ? {} : { summary: excerpt(summary) })
    });

    if (input.kind === 'map' && path.endsWith('.map.json')) {
      const mapId = path.replace(/^data\//u, '').slice(0, -'.map.json'.length);
      if (!token(mapId)) throw new ReaderFailure('invalidProjection');
      if (mapIds && !mapIds.has(mapId)) continue;
      const map = document(file);
      if (!Number.isSafeInteger(map.width) || !Number.isSafeInteger(map.height) || !Number.isSafeInteger(map.tileSize)
        || !Array.isArray(map.layers) || !record(map.events)) throw new ReaderFailure('invalidProjection');
      yield object(mapId, map.name, { mapId }, `${map.width} × ${map.height}`);
      continue;
    }

    const eventId = /^data\/events\/([^/]+)\.event\.json$/u.exec(path)?.[1];
    if ((input.kind === 'event' || input.kind === 'text') && eventId && !deleted.has(eventId)) {
      const event = document(file);
      const meta = record(event.metadata);
      const flow = record(event.logic);
      if (!meta || meta.id !== eventId || !Array.isArray(flow?.nodes) || !Array.isArray(flow.edges)) throw new ReaderFailure('invalidProjection');
      if (input.kind === 'event') {
        yield object(eventId, meta.name, { eventId }, `${flow.nodes.length} root nodes`);
      }
      if (input.kind === 'text') {
        for (const { nodeId, field, text } of textNodes(flow.nodes, 'message-box', ['message', 'buttonText'])) {
          yield object(JSON.stringify([eventId, nodeId, field]), meta.name, { eventId, nodeId, field }, text, eventId);
        }
      }
      continue;
    }

    const tableId = /^data\/database\/([^/]+)\.json$/u.exec(path)?.[1];
    if (tableId && input.kind === 'database') {
      const table = document(file);
      for (const rowId of Object.keys(table).sort()) {
        const row = record(table[rowId]);
        if (!row || !token(rowId)) throw new ReaderFailure('invalidProjection');
        const hints = { tableId, rowId };
        const key = JSON.stringify([tableId, rowId]);
        const detail = row.description ?? row.note;
        yield object(key, row.name ?? row.gameTitle, hints, typeof detail === 'string' ? detail : undefined, `${tableId}: ${rowId}`);
      }
    }
  }
}

// Subflows are separate persisted graphs under their owning node, including nested branches.
function* textNodes(nodes: unknown[], type: string, fields: readonly string[]): Generator<{ nodeId: string; field: string; text: string }> {
  const stack = [nodes.values()];
  while (stack.length) {
    const step = stack[stack.length - 1].next();
    if (step.done) { stack.pop(); continue; }
    const node = record(step.value);
    if (!node) throw new ReaderFailure('invalidProjection');
    const data = record(node.data);
    if ((data?.type ?? node.type) === type) {
      if (!token(node.id)) throw new ReaderFailure('invalidProjection');
      const params = record(data?.params);
      for (const field of fields) {
        const text = params?.[field];
        if (typeof text === 'string') yield { nodeId: node.id, field, text };
      }
    }
    const children = record(node.children)?.nodes;
    if (Array.isArray(children)) stack.push(children.values());
  }
}

function savedIds(value: unknown): Set<string> {
  if (!Array.isArray(value) || !value.every(token)) throw new ReaderFailure('invalidProjection');
  return new Set(value);
}
