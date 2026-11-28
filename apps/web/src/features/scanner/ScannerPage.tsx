import type { CheckoutLine } from '@paperloop/core';
import type { FieldReading } from '@paperloop/documents';
import type { QualityIssue } from '@paperloop/vision';
import { Camera, CircleAlert, CircleCheck, ImageUp, RotateCcw, ScanLine, TriangleAlert } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format, type Dictionary } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { useDocuments } from '../../storage/queries.ts';
import { Field } from '../../ui/Field.tsx';
import { Badge, Loading, Notice, PageHeader, type BadgeTone } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { useUpdateGuard } from '../../offline/useUpdateGuard.ts';
import { shortId } from '../documents/lookup.ts';
import { processImage, type ScanResult } from './process.ts';
import { buildScanSubmission, fieldKey, initialValue, readValue } from './scan-model.ts';

type Source = 'camera' | 'upload';
type Stage =
  | { kind: 'idle' }
  | { kind: 'processing' }
  | { kind: 'failed'; error: AppError }
  | { kind: 'review'; result: ScanResult; source: Source; capturedAt: string };

const ISSUE_KEYS: Record<QualityIssue, keyof Dictionary['scanner']['issues']> = {
  'fiducials.missing': 'fiducials',
  'geometry.inconsistent': 'geometry',
  'image.blurry': 'blurry',
  'image.dark': 'dark',
  'image.lowContrast': 'contrast',
  'image.lowResolution': 'resolution',
};
const QUALITY_TONES: Record<ScanResult['recognition']['quality'], BadgeTone> = { good: 'ok', check: 'low', poor: 'out' };
const STATUS_TONES: Record<FieldReading['status'], BadgeTone> = { read: 'current', empty: 'archived', unclear: 'out' };

/** Reads a returned document from a photo, then lets a person check every value before submitting. */
export function ScannerPage() {
  const { t, f } = useI18n();
  const { workspace } = useWorkspaceView();
  const documents = useDocuments(workspace.id);
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const readOnly = workspace.archived === 1;

  if (!documents) return <Loading />;

  const onFile = (source: Source) => async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setStage({ kind: 'processing' });
    // Let the status message render before the CPU-bound work starts.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const processed = await processImage(file, documents.checkouts);
      setStage(processed.ok ? { kind: 'review', result: processed.value, source, capturedAt: new Date().toISOString() } : { kind: 'failed', error: processed.error });
    } catch {
      setStage({ kind: 'failed', error: { code: 'image.empty' } });
    }
  };

  const pickers = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile('camera')} data-testid="scan-camera" />
      <input ref={upload} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile('upload')} data-testid="scan-upload" />
      <div className="button-row">
        <button type="button" className="button button--primary" onClick={() => camera.current?.click()} disabled={readOnly}>
          <Camera aria-hidden="true" />
          {t.scanner.camera}
        </button>
        <button type="button" className="button button--secondary" onClick={() => upload.current?.click()} disabled={readOnly}>
          <ImageUp aria-hidden="true" />
          {t.scanner.upload}
        </button>
      </div>
    </>
  );

  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={t.scanner.title} />
      {readOnly && <Notice tone="warning">{t.workspaces.archivedNotice}</Notice>}
      {stage.kind !== 'review' && (
        <section className="card scan-start" aria-labelledby="scan-start">
          <h2 id="scan-start" className="card__title">
            <ScanLine aria-hidden="true" />
            {t.scanner.title}
          </h2>
          <p className="muted">{t.scanner.intro}</p>
          {pickers}
          <details className="scan-tips">
            <summary>{t.scanner.tipsTitle}</summary>
            <ul>
              <li>{t.scanner.tips.flat}</li>
              <li>{t.scanner.tips.corners}</li>
              <li>{t.scanner.tips.steady}</li>
            </ul>
          </details>
        </section>
      )}
      {stage.kind === 'processing' && (
        <p className="loading" role="status">
          {t.scanner.processing}
        </p>
      )}
      {stage.kind === 'failed' && (
        <div data-testid="scan-error">
          <Notice tone="error" role="alert">
            {f.error(stage.error)}
          </Notice>
        </div>
      )}
      {stage.kind === 'review' && (
        <ReviewForm
          key={`${stage.result.imageSha256}:${stage.capturedAt}`}
          result={stage.result}
          source={stage.source}
          capturedAt={stage.capturedAt}
          readOnly={readOnly}
          onRetake={() => setStage({ kind: 'idle' })}
        />
      )}
    </div>
  );
}

function ReviewForm({ result, source, capturedAt, readOnly, onRetake }: { result: ScanResult; source: Source; capturedAt: string; readOnly: boolean; onRetake: () => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { workspace } = useWorkspaceView();
  const { checkout, recognition, readings } = result;
  // Mounted only while a scan is on screen and not yet submitted.
  useUpdateGuard(true, 'scan-review');
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(readings.map((r) => [fieldKey(r), initialValue(r)])));
  const [missing, setMissing] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [addToBatch, setAddToBatch] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const docPath = `${workspacePath(workspace.id)}/documents/${encodeURIComponent(checkout.documentId)}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const built = buildScanSubmission(checkout, readings, values, { imageSha256: result.imageSha256, capturedAt, source, qr: recognition.qrText, quality: recognition.quality }, note);
    if (!built.ok) {
      setMissing(built.missing);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#main [aria-invalid="true"]')?.focus());
      return;
    }
    setMissing([]);
    setBusy(true);
    const submitted = await repository.submitDocument(workspace.id, built.payload, { addToBatch });
    setBusy(false);
    if (!submitted.ok) {
      setError(submitted.error);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#scan-submit-error')?.focus());
      return;
    }
    toast(submitted.value.status === 'duplicate' ? t.scanner.toastDuplicate : format(t.scanner.toastRecorded, { id: shortId(checkout.documentId) }));
    navigate(docPath);
  };

  const QualityIcon = recognition.quality === 'good' ? CircleCheck : recognition.quality === 'check' ? TriangleAlert : CircleAlert;
  return (
    <>
      <section className="card" aria-labelledby="scan-identified">
        <h2 id="scan-identified" className="card__title">
          <Link to={docPath} data-testid="scan-document">
            {format(t.scanner.identified, { id: shortId(checkout.documentId), n: checkout.baseSequence })}
          </Link>
        </h2>
        <p className="badges-row">
          <span className="muted small">{t.scanner.qualityTitle}</span>
          <Badge tone={QUALITY_TONES[recognition.quality]}>
            <QualityIcon aria-hidden="true" className="badge__icon" />
            <span data-testid="scan-quality" data-quality={recognition.quality}>
              {t.scanner.quality[recognition.quality]}
            </span>
          </Badge>
        </p>
        {recognition.issues.length > 0 && (
          <ul className="scan-issues small">
            {recognition.issues.map((issue) => (
              <li key={issue}>{t.scanner.issues[ISSUE_KEYS[issue]]}</li>
            ))}
          </ul>
        )}
        <figure className="scan-photo">
          <img src={result.overlay} alt={format(t.scanner.photoAlt, { id: shortId(checkout.documentId) })} width={recognition.width} height={recognition.height} />
          <figcaption className="muted small">{t.scanner.legend}</figcaption>
        </figure>
        <button type="button" className="button button--secondary" onClick={onRetake}>
          <RotateCcw aria-hidden="true" />
          {t.scanner.retake}
        </button>
      </section>

      <section className="section" aria-labelledby="scan-review">
        <h2 id="scan-review" className="section-title">
          {t.scanner.reviewTitle}
        </h2>
        <p className="muted">{t.scanner.reviewIntro}</p>
        {checkout.status !== 'open' && <Notice tone="warning">{t.scanner.alreadyReceived}</Notice>}
        {error && (
          <div id="scan-submit-error" tabIndex={-1}>
            <Notice tone="error" role="alert">
              {f.error(error)}
            </Notice>
          </div>
        )}
        <form className="stack" onSubmit={submit} noValidate>
          {checkout.lines.map((line) => (
            <ScanLineForm
              key={line.itemId}
              line={line}
              readings={readings.filter((r) => r.itemId === line.itemId)}
              values={values}
              missing={missing}
              onChange={(key, value) => setValues((all) => ({ ...all, [key]: value }))}
            />
          ))}
          <Field label={`${t.scanner.note} (${t.common.optional})`}>
            {(props) => <input {...props} type="text" value={note} maxLength={280} autoComplete="off" onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <label className="toolbar__check">
            <input type="checkbox" checked={addToBatch} onChange={(e) => setAddToBatch(e.target.checked)} />
            {t.scanner.addToBatch}
          </label>
          <button type="submit" className="button button--primary" disabled={busy || readOnly}>
            {t.scanner.submit}
          </button>
        </form>
      </section>
    </>
  );
}

function ScanLineForm({
  line,
  readings,
  values,
  missing,
  onChange,
}: {
  line: CheckoutLine;
  readings: readonly FieldReading[];
  values: Readonly<Record<string, string>>;
  missing: readonly string[];
  onChange: (key: string, value: string) => void;
}) {
  const { t, f } = useI18n();
  return (
    <fieldset className="card transcribe-line" data-item={line.name}>
      <legend className="transcribe-line__title">
        <span>{line.name}</span>
        <span className="muted small">{format(t.transcribe.printed, { qty: f.quantity(line.quantity, line.unit) })}</span>
      </legend>
      <div className="form-row form-row--pair">
        {readings.map((r) => {
          const key = fieldKey(r);
          const value = values[key] ?? '';
          const confirmed = readValue(value);
          const corrected = r.status === 'unclear' ? confirmed !== null : confirmed !== null && confirmed !== r.value;
          const hint = [
            r.status === 'unclear' ? t.scanner.recognizedNone : format(t.scanner.recognized, { value: f.number.format(r.value ?? 0) }),
            r.status === 'unclear' ? '' : format(t.scanner.confidence, { value: `${Math.round(r.confidence * 100)} %` }),
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <div key={key} className="scan-field" data-field={key} data-status={r.status}>
              <p className="badges-row">
                <Badge tone={STATUS_TONES[r.status]}>{t.scanner.status[r.status]}</Badge>
                {corrected && <Badge tone="planned">{t.scanner.corrected}</Badge>}
              </p>
              <Field label={`${r.field === 'withdraw' ? t.transcribe.withdraw : t.transcribe.add} (${t.units[line.unit].other})`} hint={hint} error={missing.includes(key) ? t.scanner.required : null}>
                {(props) => (
                  <input {...props} type="text" inputMode="numeric" autoComplete="off" maxLength={3} value={value} onChange={(e) => onChange(key, e.target.value)} />
                )}
              </Field>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
