import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CircleCheck, ImagePlus, LoaderCircle, ScanLine, TriangleAlert, X } from "lucide-react";
import {
  assignLocalBatchResultScreens,
  calculateLocalTeamfightParticipation,
  findLocalScanAnomalies,
  formatLocalDurationEntry,
  normalizeScannerHeroKey,
  parseLocalOcrDuration,
  rescanLocalResultField,
  scaleLocalOcrReviewScore,
  scanLocalResultScreens,
  validateLocalScannerDraft,
} from "../lib/localResultScanner";

const TRUSTED_CONFIDENCE = 99;
const ACCEPTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const FIELD_LABELS = {
  kills: "K",
  deaths: "D",
  assists: "A",
  gold: "Gold",
  damage: "Damage",
  damageTaken: "Damage taken",
  ir: "IR",
};

function displayOcrRaw(value) {
  return String(value || "").replace(/\s+/g, " ").trim() || "?";
}

function useObjectUrl(file) {
  const url = useMemo(() => file ? URL.createObjectURL(file) : "", [file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

function imageFilesFromList(files) {
  return Array.from(files || []).filter((file) => ACCEPTED_IMAGE_TYPES.has(String(file?.type || "").toLowerCase()));
}

function ScreenshotInput({ id, label, description, file, onChange, multiple = false, onFiles, disabled = false }) {
  const [dragging, setDragging] = useState(false);
  const previewUrl = useObjectUrl(file);
  const receiveFiles = (files) => {
    if (disabled) return;
    const images = imageFilesFromList(files);
    if (!images.length) return;
    if (multiple) onFiles?.(images);
    else onChange?.(images[0]);
  };
  const receivePaste = (event) => {
    const itemFiles = Array.from(event.clipboardData?.items || [])
      .filter((item) => item.kind === "file" && String(item.type || "").startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    const images = itemFiles.length ? itemFiles : imageFilesFromList(event.clipboardData?.files);
    if (!images.length) return;
    event.preventDefault();
    receiveFiles(images);
  };

  return (
    <div
      className={`local-scan-file${file ? " has-file" : ""}${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
      tabIndex={disabled ? -1 : 0}
      onPaste={receivePaste}
      onDragEnter={(event) => { if (!disabled) { event.preventDefault(); setDragging(true); } }}
      onDragOver={(event) => { if (!disabled) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDragging(true); } }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        receiveFiles(event.dataTransfer.files);
      }}
    >
      <div className="local-scan-file-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </div>
      {file && (
        <div className="local-scan-file-preview">
          <img src={previewUrl} alt={`Local preview of ${label}`} />
          <span title={file.name}>{file.name}</span>
        </div>
      )}
      <label
        className="btn small local-scan-file-action"
        htmlFor={disabled ? undefined : id}
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          document.getElementById(id)?.click();
        }}
      >
        <ImagePlus size={15} aria-hidden="true" /> {file ? "Replace" : multiple ? "Choose screenshots" : "Choose screenshot"}
      </label>
      <input
        id={id}
        type="file"
        disabled={disabled}
        multiple={multiple}
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          receiveFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function UploadedScreenshotCard({ kind, file, onOpen }) {
  const previewUrl = useObjectUrl(file);
  const label = kind === "scoreboard" ? "K/D/A + Gold" : "Damage";
  return (
    <button type="button" className="local-scan-source-card" onClick={(event) => onOpen({ kind, file, label, trigger: event.currentTarget })}>
      <img src={previewUrl} alt="" />
      <span><strong>{label}</strong><small>{file.name || "Uploaded screenshot"}</small></span>
      <span className="local-scan-source-action">Open</span>
    </button>
  );
}

function SourceScreenshotViewer({ sourceFiles = {} }) {
  const [activeSource, setActiveSource] = useState(null);
  const closeButtonRef = useRef(null);
  const sectionTitleId = useId();
  const dialogTitleId = useId();
  const fullPreviewUrl = useObjectUrl(activeSource?.file);
  const entries = Object.entries(sourceFiles).filter(([, file]) => file);

  useEffect(() => {
    if (!activeSource) return;
    window.requestAnimationFrame(() => closeButtonRef.current?.focus());
  }, [activeSource]);

  const closeSource = () => {
    const trigger = activeSource?.trigger;
    setActiveSource(null);
    window.requestAnimationFrame(() => trigger?.focus());
  };

  if (!entries.length) return null;
  return (
    <>
      <section className="local-scan-sources" aria-labelledby={sectionTitleId}>
        <div className="local-scan-sources-header">
          <strong id={sectionTitleId}>Uploaded screenshots</strong>
          <small>Open them to compare the values.</small>
        </div>
        <div className="local-scan-source-grid">
          {entries.map(([kind, file]) => <UploadedScreenshotCard key={kind} kind={kind} file={file} onOpen={setActiveSource} />)}
        </div>
      </section>
      {activeSource && (
        <div
          className="local-scan-source-overlay"
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeSource(); }}
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              event.preventDefault();
              closeButtonRef.current?.focus();
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeSource();
            }
          }}
        >
          <div className="local-scan-source-dialog" role="dialog" aria-modal="true" aria-labelledby={dialogTitleId}>
            <div className="local-scan-source-dialog-header">
              <div><strong id={dialogTitleId}>{`${activeSource.label} screenshot`}</strong><small>{activeSource.file.name || "Uploaded screenshot"} · stays on this device</small></div>
              <button ref={closeButtonRef} type="button" className="btn local-scan-close" onClick={closeSource} aria-label="Close screenshot viewer"><X size={19} /></button>
            </div>
            <div className="local-scan-source-full"><img src={fullPreviewUrl} alt={`Full uploaded ${activeSource.label} screenshot`} /></div>
          </div>
        </div>
      )}
    </>
  );
}

function minimumConfidence(row, fields, includeIr) {
  const values = fields.map((field) => row.fieldConfidence[field] || 0);
  if (includeIr) values.push(row.irConfidence || 0);
  return values.length ? Math.min(...values.filter((value) => Number.isFinite(value))) : 0;
}

function EvidenceCrop({ file, evidence, label, confidence, raw, rescanning, status, onRescan }) {
  const canvasRef = useRef(null);
  const previewUrl = useObjectUrl(file);
  const rectangle = evidence?.rectangle;

  useEffect(() => {
    if (!previewUrl || !rectangle || !canvasRef.current) return undefined;
    let cancelled = false;
    const sourceImage = new Image();
    sourceImage.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const paddingX = rectangle.width * 0.7;
      const paddingY = rectangle.height * 1.2;
      const normalizedX = Math.max(0, rectangle.x - paddingX);
      const normalizedY = Math.max(0, rectangle.y - paddingY);
      const normalizedWidth = Math.min(1 - normalizedX, rectangle.width + paddingX * 2);
      const normalizedHeight = Math.min(1 - normalizedY, rectangle.height + paddingY * 2);
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      canvas.width = 560;
      canvas.height = 180;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        sourceImage,
        normalizedX * sourceImage.naturalWidth,
        normalizedY * sourceImage.naturalHeight,
        normalizedWidth * sourceImage.naturalWidth,
        normalizedHeight * sourceImage.naturalHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    };
    sourceImage.src = previewUrl;
    return () => {
      cancelled = true;
      sourceImage.onload = null;
    };
  }, [previewUrl, rectangle]);

  if (!evidence) {
    return (
      <div className="local-scan-evidence empty">
        <strong>Where a value comes from</strong>
        <span>Select a value to see its piece of the screenshot.</span>
      </div>
    );
  }

  return (
    <div className="local-scan-evidence">
      <div className="local-scan-evidence-header">
        <div>
          <strong>{label}</strong>
          <small>{`Read as: ${raw || "nothing"} · certainty ${confidence}%`}</small>
        </div>
        <button type="button" className="btn small" onClick={onRescan} disabled={!file || rescanning}>
          {rescanning ? <LoaderCircle className="local-scan-spinner" size={14} /> : <ScanLine size={14} />}
          {rescanning ? "Reading again…" : "Read this value again"}
        </button>
      </div>
      {file ? <canvas ref={canvasRef} role="img" aria-label={`Screenshot crop for ${label}`} /> : <span>The screenshot is no longer available.</span>}
      {status && <small className="local-scan-evidence-status" aria-live="polite">{status}</small>}
    </div>
  );
}

function LocalScanResultReview({ result, game, heroIcons, onApply, onApplied, applied = false, applyLabel = "Use these values" }) {
  const [reviewRows, setReviewRows] = useState([]);
  const [duration, setDuration] = useState("");
  const [teamKills, setTeamKills] = useState("");
  const [opponentTeamKills, setOpponentTeamKills] = useState("");
  const [matchResult, setMatchResult] = useState("");
  const [mvpPickIndex, setMvpPickIndex] = useState("");
  const [verified, setVerified] = useState(false);
  const [labVerified, setLabVerified] = useState(false);
  const [selectedCell, setSelectedCell] = useState(null);
  const [rescanStatus, setRescanStatus] = useState("");
  const [rescanning, setRescanning] = useState(false);
  const rescanAbortRef = useRef(null);
  const initialGameDurationRef = useRef(game.duration);

  useEffect(() => {
    setDuration(result.duration || initialGameDurationRef.current || "");
    setTeamKills(result.teamKills === null || result.teamKills === undefined ? "" : String(result.teamKills));
    setOpponentTeamKills(result.opponentTeamKills === null || result.opponentTeamKills === undefined ? "" : String(result.opponentTeamKills));
    setMatchResult(result.result || "");
    setMvpPickIndex(result.mvpPickIndex === null || result.mvpPickIndex === undefined ? "" : String(result.mvpPickIndex));
    setReviewRows(result.rows.map((row) => ({
      ...row,
      ir: row.ir === null ? "" : String(row.ir),
      evidence: { ...(row.evidence || {}) },
      values: Object.fromEntries(Object.entries(row.values).map(([field, value]) => [field, value === null ? "" : String(value)])),
    })));
    const firstField = result.requiredFields?.[0] || (result.detectedKinds?.includes("scoreboard") ? "ir" : "");
    setSelectedCell(firstField && result.rows[0] ? { pickIndex: result.rows[0].pickIndex, field: firstField } : null);
    setVerified(false);
    setLabVerified(false);
    setRescanStatus("");
  }, [result]);

  useEffect(() => () => rescanAbortRef.current?.abort(), []);

  // Any change by hand means the person has to look again before applying.
  const touched = () => { setVerified(false); setLabVerified(false); };
  const readAs = (raw, confidence, found) => found ? `Read as: ${displayOcrRaw(raw)} · certainty ${Math.round(confidence)}%` : "Could not be read";
  const updateReviewValue = (pickIndex, field, value) => {
    touched();
    if (field === "ir") {
      const normalized = String(value || "").replace(",", ".").replace(/[^0-9.]/g, "");
      const firstDot = normalized.indexOf(".");
      const cleaned = firstDot < 0
        ? normalized.slice(0, 2)
        : `${normalized.slice(0, firstDot).slice(0, 2)}.${normalized.slice(firstDot + 1).replace(/\./g, "").slice(0, 1)}`;
      setReviewRows((rows) => rows.map((row) => row.pickIndex === pickIndex ? { ...row, ir: cleaned, irConfidence: 0 } : row));
      return;
    }
    const digits = String(value || "").replace(/\D/g, "");
    setReviewRows((rows) => rows.map((row) => row.pickIndex === pickIndex
      ? { ...row, values: { ...row.values, [field]: digits }, fieldConfidence: { ...row.fieldConfidence, [field]: 0 } }
      : row));
  };

  const requiredFields = result.requiredFields || [];
  const hasScoreboard = Boolean(result.detectedKinds?.includes("scoreboard"));
  const showTeamfightParticipation = requiredFields.includes("kills") && requiredFields.includes("assists");
  const reviewedKillValues = reviewRows.map((row) => row.values.kills === "" ? null : Number(row.values.kills));
  const reviewedTeamKills = showTeamfightParticipation && reviewedKillValues.every(Number.isSafeInteger)
    ? reviewedKillValues.reduce((total, value) => total + value, 0)
    : null;
  const reviewedHeaderTeamKills = teamKills === "" ? null : Number(teamKills);
  const reviewedOpponentTeamKills = opponentTeamKills === "" ? null : Number(opponentTeamKills);
  const killCheckMismatch = reviewedHeaderTeamKills !== null && reviewedTeamKills !== null && reviewedHeaderTeamKills !== reviewedTeamKills;
  const teamfightKillBase = reviewedHeaderTeamKills;
  const durationComplete = !hasScoreboard || Boolean(parseLocalOcrDuration(duration));
  const teamKillsComplete = !hasScoreboard || (Number.isSafeInteger(reviewedHeaderTeamKills) && reviewedHeaderTeamKills >= 0 && reviewedHeaderTeamKills <= 99);
  const opponentTeamKillsComplete = !hasScoreboard || reviewedOpponentTeamKills === null
    || (Number.isSafeInteger(reviewedOpponentTeamKills) && reviewedOpponentTeamKills >= 0 && reviewedOpponentTeamKills <= 99);
  const resultComplete = !hasScoreboard || matchResult === "Win" || matchResult === "Loss";
  const ratingsComplete = !hasScoreboard || reviewRows.every((row) => {
    const value = Number(row.ir);
    return row.ir !== "" && Number.isFinite(value) && value >= 3 && value <= 20;
  });
  const reviewComplete = durationComplete && teamKillsComplete && opponentTeamKillsComplete && resultComplete && ratingsComplete && reviewRows.every((row) => requiredFields.every((field) => {
    const value = row.values[field];
    return value !== "" && Number.isSafeInteger(Number(value)) && Number(value) >= 0;
  }));
  const reviewedRowsForValidation = reviewRows.map((row) => ({
    ...row,
    values: Object.fromEntries(Object.entries(row.values).map(([field, value]) => [field, value === "" ? null : Number(value)])),
  }));
  const dynamicAnomalies = hasScoreboard
    ? findLocalScanAnomalies({ rows: reviewedRowsForValidation, teamKills: reviewedHeaderTeamKills, opponentTeamKills: reviewedOpponentTeamKills })
    : findLocalScanAnomalies({ rows: reviewedRowsForValidation });
  const initialWarnings = result.warnings || [];
  const newDynamicWarnings = dynamicAnomalies.filter((warning) => !initialWarnings.some((initialWarning) => initialWarning.endsWith(warning)));
  const reviewWarnings = [...new Set([...initialWarnings, ...newDynamicWarnings.map((warning) => `Look at this: ${warning}`)])];
  if (killCheckMismatch && !reviewWarnings.some((warning) => warning.includes("Player kills add up"))) {
    reviewWarnings.push(`Player kills add up to ${reviewedTeamKills}, but the team score is ${reviewedHeaderTeamKills}.`);
  }
  const allFieldConfidences = reviewRows.flatMap((row) => [
    ...requiredFields.map((field) => row.fieldConfidence[field] || 0),
    ...(hasScoreboard ? [row.irConfidence || 0] : []),
  ]);
  const trustedValues = allFieldConfidences.filter((confidence) => confidence >= TRUSTED_CONFIDENCE).length;
  const belowTrustedGate = allFieldConfidences.some((confidence) => confidence < TRUSTED_CONFIDENCE)
    || (hasScoreboard && (result.durationConfidence < TRUSTED_CONFIDENCE
      || result.teamKillsConfidence < TRUSTED_CONFIDENCE
      || (reviewedOpponentTeamKills !== null && result.opponentTeamKillsConfidence < TRUSTED_CONFIDENCE)
      || result.resultConfidence < TRUSTED_CONFIDENCE));
  const mvpChanged = hasScoreboard && String(mvpPickIndex) !== String(result.mvpPickIndex ?? "");
  if (mvpChanged) reviewWarnings.push("You changed the MVP. Compare it with the screenshot.");
  else if (hasScoreboard && mvpPickIndex && !result.mvpTrusted) reviewWarnings.push("The MVP badge is not certain. Compare it with the screenshot.");
  const needsVerification = Boolean(reviewWarnings.length || belowTrustedGate);
  const canApply = reviewComplete && (!needsVerification || verified) && !rescanning && !applied;

  const selectedRow = reviewRows.find((row) => row.pickIndex === selectedCell?.pickIndex);
  const selectedEvidence = selectedRow?.evidence?.[selectedCell?.field];
  const selectedConfidence = selectedCell?.field === "ir" ? selectedRow?.irConfidence || 0 : selectedRow?.fieldConfidence?.[selectedCell?.field] || 0;
  const selectedRaw = selectedCell?.field === "ir" ? selectedRow?.irRaw || "" : selectedRow?.raw?.[selectedCell?.field] || "";
  const selectedFile = selectedEvidence ? result.sourceFiles?.[selectedEvidence.sourceKind] : null;
  const selectedLabel = selectedRow && selectedCell ? `${selectedRow.player} · ${selectedRow.hero} · ${FIELD_LABELS[selectedCell.field] || selectedCell.field}` : "";

  const runFocusedRescan = async () => {
    if (!selectedRow || !selectedEvidence || !selectedFile || !selectedCell) return;
    rescanAbortRef.current?.abort();
    const controller = new AbortController();
    rescanAbortRef.current = controller;
    setRescanning(true);
    setRescanStatus("Reading this value again…");
    try {
      const rescanned = await rescanLocalResultField({
        file: selectedFile,
        kind: selectedEvidence.sourceKind,
        side: selectedEvidence.side,
        rowIndex: selectedEvidence.rowIndex,
        field: selectedCell.field,
        signal: controller.signal,
        onProgress: setRescanStatus,
      });
      if (rescanned.value === null || rescanned.value === "") throw new Error("This value still cannot be read. Type it from the picture.");
      setReviewRows((rows) => rows.map((row) => {
        if (row.pickIndex !== selectedCell.pickIndex) return row;
        if (selectedCell.field === "ir") {
          return { ...row, ir: String(rescanned.value), irConfidence: Math.round(rescanned.confidence), irRaw: rescanned.raw, irDisagreement: rescanned.disagreement, evidence: { ...row.evidence, ir: rescanned.evidence } };
        }
        return {
          ...row,
          values: { ...row.values, [selectedCell.field]: String(rescanned.value) },
          fieldConfidence: { ...row.fieldConfidence, [selectedCell.field]: Math.round(rescanned.confidence) },
          raw: { ...row.raw, [selectedCell.field]: rescanned.raw },
          evidence: { ...row.evidence, [selectedCell.field]: rescanned.evidence },
        };
      }));
      setVerified(false);
      setLabVerified(false);
      setRescanStatus(`Read again: ${rescanned.value}, certainty ${Math.round(rescanned.confidence)}%.`);
    } catch (error) {
      if (!controller.signal.aborted) setRescanStatus(error instanceof Error ? error.message : "Reading it again did not work.");
    } finally {
      if (rescanAbortRef.current === controller) rescanAbortRef.current = null;
      setRescanning(false);
    }
  };

  const applyResults = () => {
    if (!canApply) return;
    const mvpRow = reviewRows.find((row) => String(row.pickIndex) === String(mvpPickIndex));
    const payload = {
      rows: reviewRows.map((row) => ({
        pickIndex: row.pickIndex,
        hero: row.hero,
        player: row.player,
        playerId: row.playerId || "",
        ir: hasScoreboard ? row.ir : undefined,
        values: Object.fromEntries(requiredFields.map((field) => [field, row.values[field]])),
      })),
      duration: parseLocalOcrDuration(duration) || duration,
      result: hasScoreboard ? matchResult : "",
      mvp: hasScoreboard ? mvpRow?.player || "" : "",
      mvpPlayerId: hasScoreboard ? mvpRow?.playerId || "" : "",
      teamKills: hasScoreboard ? reviewedHeaderTeamKills : null,
      opponentTeamKills: hasScoreboard ? reviewedOpponentTeamKills : null,
      scanReview: { checkedAgainstScreenshot: labVerified, reviewedAt: new Date().toISOString() },
    };
    if (onApply(payload) === false) return;
    onApplied?.();
  };

  return (
    <div className="local-scan-review">
      <div className="local-scan-review-header">
        <div><strong>Check the values</strong><small>Highlighted values need a look. The score is the reader's own certainty × 1.7, at most 98; 99 means that three readings agree or another number confirms the value. It is not a measured accuracy.</small></div>
        <div className="local-scan-diagnostics">
          {(result.diagnostics || []).map((diagnostic) => (
            <span key={diagnostic.kind} className={diagnostic.trusted ? "trusted" : "warning"} title={`${diagnostic.fileName} · ${diagnostic.detectionSource}`}>
              {`${diagnostic.kind === "scoreboard" ? "K/D/A + Gold" : "Damage"}: ${diagnostic.side}, heroes ${diagnostic.heroConfidence}%`}
            </span>
          ))}
          <span className={trustedValues === allFieldConfidences.length ? "trusted" : "warning"}>{`${trustedValues} of ${allFieldConfidences.length} values sure`}</span>
        </div>
      </div>

      <SourceScreenshotViewer sourceFiles={result.sourceFiles} />

      <div className="local-scan-review-table-wrap">
        <table className="local-scan-review-table">
          <thead><tr><th>Player · hero</th>{requiredFields.map((field) => <th key={field}>{FIELD_LABELS[field]}</th>)}{hasScoreboard && <th>IR</th>}{showTeamfightParticipation && <th title="Calculated from (Kills + Assists) / team kills">TFP</th>}<th>Score</th></tr></thead>
          <tbody>
            {reviewRows.map((row) => {
              const confidence = minimumConfidence(row, requiredFields, hasScoreboard);
              const iconUrl = heroIcons[normalizeScannerHeroKey(row.hero)] || "";
              const teamfightParticipation = calculateLocalTeamfightParticipation(row.values.kills, row.values.assists, teamfightKillBase);
              return (
                <tr key={row.pickIndex}>
                  <td data-label="Player"><span className="local-scan-player">{iconUrl && <img src={iconUrl} alt="" width="30" height="30" />}<span><strong>{row.player}</strong><small>{row.hero}</small></span></span></td>
                  {requiredFields.map((field) => {
                    const lowConfidence = (row.fieldConfidence[field] || 0) < TRUSTED_CONFIDENCE || row.values[field] === "";
                    return <td key={field} data-label={FIELD_LABELS[field]}><input type="text" inputMode="numeric" value={row.values[field] ?? ""} onFocus={() => { setSelectedCell({ pickIndex: row.pickIndex, field }); setRescanStatus(""); }} onChange={(event) => updateReviewValue(row.pickIndex, field, event.target.value)} className={lowConfidence ? "needs-review" : ""} aria-label={`${FIELD_LABELS[field]} for ${row.player} using ${row.hero}`} title={`Certainty ${Math.round(row.fieldConfidence[field] || 0)}%`} /></td>;
                  })}
                  {hasScoreboard && <td data-label="IR"><input type="text" inputMode="decimal" value={row.ir ?? ""} onFocus={() => { setSelectedCell({ pickIndex: row.pickIndex, field: "ir" }); setRescanStatus(""); }} onChange={(event) => updateReviewValue(row.pickIndex, "ir", event.target.value)} className={!row.ir || Number(row.ir) < 3 || Number(row.ir) > 20 || (row.irConfidence || 0) < TRUSTED_CONFIDENCE ? "needs-review" : ""} aria-label={`IR grade for ${row.player} using ${row.hero}`} title={`Certainty ${Math.round(row.irConfidence || 0)}%`} /></td>}
                  {showTeamfightParticipation && <td data-label="TFP"><span className="local-scan-derived" title="Calculated from (Kills + Assists) / team kills">{teamfightParticipation === null ? "—" : `${teamfightParticipation}%`}</span></td>}
                  <td data-label="Score"><span className={`local-scan-confidence ${confidence >= TRUSTED_CONFIDENCE ? "good" : "low"}`}>{scaleLocalOcrReviewScore(confidence)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <EvidenceCrop file={selectedFile} evidence={selectedEvidence} label={selectedLabel} confidence={selectedConfidence} raw={selectedRaw} rescanning={rescanning} status={rescanStatus} onRescan={runFocusedRescan} />

      {hasScoreboard && (
        <div className="local-scan-game-summary">
          <label className="local-scan-field"><span>Result</span><select aria-label="Result" value={matchResult} onChange={(event) => { setMatchResult(event.target.value); touched(); }} className={!resultComplete || !result.result || result.resultConfidence < TRUSTED_CONFIDENCE ? "needs-review" : ""}><option value="">Choose…</option><option value="Win">Win</option><option value="Loss">Loss</option></select><small>{result.result ? `Certainty ${Math.round(result.resultConfidence)}%` : "Not clear from the MVP badges"}</small></label>
          <label className="local-scan-field"><span>Duration (mm:ss)</span><input aria-label="Duration (mm:ss)" type="text" inputMode="numeric" value={duration} onChange={(event) => { setDuration(formatLocalDurationEntry(event.target.value)); touched(); }} placeholder="1842" className={!durationComplete || !result.duration || result.durationConfidence < TRUSTED_CONFIDENCE ? "needs-review" : ""} /><small>{readAs(result.durationRaw, result.durationConfidence, Boolean(result.duration))}</small></label>
          <label className="local-scan-field"><span>Our kills</span><input aria-label="Our kills" type="text" inputMode="numeric" value={teamKills} onChange={(event) => { setTeamKills(event.target.value.replace(/\D/g, "").slice(0, 2)); touched(); }} className={!teamKillsComplete || result.teamKills === null || result.teamKillsConfidence < TRUSTED_CONFIDENCE || killCheckMismatch ? "needs-review" : ""} /><small>{readAs(result.teamKillsRaw, result.teamKillsConfidence, result.teamKills !== null)}</small></label>
          <label className="local-scan-field"><span>Opponent kills (optional)</span><input aria-label="Opponent kills (optional)" type="text" inputMode="numeric" value={opponentTeamKills} onChange={(event) => { setOpponentTeamKills(event.target.value.replace(/\D/g, "").slice(0, 2)); touched(); }} className={!opponentTeamKillsComplete || (reviewedOpponentTeamKills !== null && result.opponentTeamKillsConfidence < TRUSTED_CONFIDENCE) ? "needs-review" : ""} /><small>{readAs(result.opponentTeamKillsRaw, result.opponentTeamKillsConfidence, result.opponentTeamKills !== null)}</small></label>
          <label className="local-scan-field"><span>MVP (optional)</span><select aria-label="MVP (optional)" value={mvpPickIndex} onChange={(event) => { setMvpPickIndex(event.target.value); touched(); }} className={mvpChanged || (mvpPickIndex && !result.mvpTrusted) ? "needs-review" : ""}><option value="">Not read</option>{reviewRows.map((row) => <option key={row.pickIndex} value={row.pickIndex}>{`${row.player} · ${row.hero}`}</option>)}</select><small>{result.mvp ? `Certainty ${Math.round(result.mvpConfidence)}%` : "Leave empty if the badge is unclear"}</small></label>
        </div>
      )}

      {showTeamfightParticipation && reviewedTeamKills !== null && reviewedHeaderTeamKills !== null && !killCheckMismatch && <div className="local-scan-kill-check"><CircleCheck size={16} /><span>{`The kills of the five players add up to the team's ${reviewedTeamKills}.`}</span></div>}

      {needsVerification && <div className="local-scan-warning-block"><div><TriangleAlert size={16} /><strong>Some values need attention</strong></div>{reviewWarnings.length > 0 && <ul>{reviewWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}<label className="local-scan-check"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />I checked the heroes and every highlighted value against the screenshot.</label></div>}
      <label className="local-scan-check"><input type="checkbox" checked={labVerified} onChange={(event) => setLabVerified(event.target.checked)} />I compared every value with the screenshot (optional).</label>
      {!reviewComplete && <div className="local-scan-alert error"><TriangleAlert size={16} /> <span>Still empty or not valid: fill in every value, the IR, the duration, our kills and the result.</span></div>}
      <button type="button" className="btn primary local-scan-apply" onClick={applyResults} disabled={!canApply}><CircleCheck size={17} /> {applyLabel}</button>
    </div>
  );
}

export default function LocalResultScanner({ game, gameIndex, heroIcons, onApply, onClose }) {
  const [scoreboardFile, setScoreboardFile] = useState(null);
  const [dataFile, setDataFile] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ message: "", value: 0 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const scanAbortRef = useRef(null);
  const draftError = validateLocalScannerDraft(game.ourPicks || [], heroIcons);

  useEffect(() => () => scanAbortRef.current?.abort(), []);
  const resetResult = () => { setResult(null); setError(""); setProgress({ message: "", value: 0 }); };
  const chooseScoreboard = (file) => { setScoreboardFile(file); resetResult(); };
  const chooseData = (file) => { setDataFile(file); resetResult(); };

  const runScan = async () => {
    scanAbortRef.current?.abort();
    const scanController = new AbortController();
    scanAbortRef.current = scanController;
    setError("");
    setResult(null);
    setScanning(true);
    setProgress({ message: "Preparing the screenshots…", value: 0 });
    try {
      const output = await scanLocalResultScreens({
        scoreboardFile,
        dataFile,
        picks: game.ourPicks || [],
        heroIcons,
        signal: scanController.signal,
        onProgress: ({ message, progress: value }) => setProgress({ message, value: Math.max(0, Math.min(1, Number(value || 0))) }),
      });
      setResult(output);
      setProgress({ message: "Done. Check the highlighted values.", value: 1 });
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "The scan did not work.");
      if (scanController.signal.aborted) setProgress({ message: "", value: 0 });
    } finally {
      if (scanAbortRef.current === scanController) { scanAbortRef.current = null; setScanning(false); }
    }
  };

  const closeScanner = () => { scanAbortRef.current?.abort(); onClose(); };

  return (
    <section className="local-result-scanner" aria-labelledby={`local-scan-title-${game.id}`}>
      <div className="local-scan-header"><div><h4 id={`local-scan-title-${game.id}`}>{`Scan the result screens, game ${gameIndex + 1}`}</h4><p>The screenshots stay on this device. Paste, drop, or choose them below. This scanner is a beta: check every value before you use it.</p></div><button type="button" className="btn local-scan-close" onClick={closeScanner} aria-label={`Close the scanner of game ${gameIndex + 1}`}><X size={17} /></button></div>
      <div className="local-scan-scope"><strong>Use the whole result screen (16:9).</strong><span>Nothing may cover the rows of the players. The kind of screen and our side are found automatically.</span></div>
      {draftError && <div className="local-scan-alert error"><TriangleAlert size={16} /> <span>{draftError}</span></div>}
      <div className="local-scan-files">
        <ScreenshotInput id={`scoreboard-screenshot-${game.id}`} label="K/D/A + Gold screen" description={'The open screen shows K/D/A and Gold; its bottom button says "Data"'} file={scoreboardFile} onChange={chooseScoreboard} disabled={scanning} />
        <ScreenshotInput id={`data-screenshot-${game.id}`} label="Damage screen" description={'The open screen shows damage bars; its bottom button says "Equipment"'} file={dataFile} onChange={chooseData} disabled={scanning} />
      </div>
      <div className="local-scan-actions"><button type="button" className={`btn local-scan-run${result ? "" : " primary"}`} onClick={runScan} disabled={Boolean(draftError) || (!scoreboardFile && !dataFile) || scanning}>{scanning ? <LoaderCircle className="local-scan-spinner" size={17} /> : <ScanLine size={17} />}{scanning ? "Scanning…" : "Scan"}</button>{scanning && <button type="button" className="btn" onClick={() => scanAbortRef.current?.abort()}><X size={16} /> Stop</button>}</div>
      {(scanning || progress.message) && <div className="local-scan-progress" aria-live="polite"><div><span>{progress.message}</span><strong>{Math.round(progress.value * 100)}%</strong></div><span className="local-scan-progress-track"><span style={{ width: `${Math.round(progress.value * 100)}%` }} /></span>{scanning && <small>Every value is read several times. A step that hangs stops by itself.</small>}</div>}
      {error && <div className="local-scan-alert error"><TriangleAlert size={16} /> <span>{error}</span></div>}
      {result && <LocalScanResultReview result={result} game={game} heroIcons={heroIcons} onApply={onApply} onApplied={onClose} />}
    </section>
  );
}

function createBatchSlots(games, existing = []) {
  return games.map((game, index) => {
    const previous = existing.find((slot) => slot.gameId === game.id);
    return previous || { gameId: game.id, gameIndex: index, scoreboardFile: null, dataFile: null, scoreboardMatchConfidence: null, dataMatchConfidence: null, result: null, error: "", state: "waiting", applied: false };
  }).map((slot, index) => ({ ...slot, gameIndex: index }));
}

export function BatchLocalResultScanner({ games, heroIcons, onApply, onClose }) {
  const [slots, setSlots] = useState(() => createBatchSlots(games));
  const [matching, setMatching] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ message: "", value: 0 });
  const [error, setError] = useState("");
  const scanAbortRef = useRef(null);

  useEffect(() => setSlots((current) => createBatchSlots(games, current)), [games]);
  useEffect(() => () => scanAbortRef.current?.abort(), []);

  const updateSlotFile = (gameId, key, file) => {
    const confidenceKey = key === "scoreboardFile" ? "scoreboardMatchConfidence" : "dataMatchConfidence";
    setSlots((current) => current.map((slot) => slot.gameId === gameId ? { ...slot, [key]: file, [confidenceKey]: null, result: null, error: "", state: "waiting", applied: false } : slot));
    setError("");
  };

  const autoMatchFiles = async (files) => {
    const availableGameIndexesByKind = {
      scoreboard: slots.filter((slot) => !slot.scoreboardFile).map((slot) => slot.gameIndex),
      data: slots.filter((slot) => !slot.dataFile).map((slot) => slot.gameIndex),
    };
    if (!availableGameIndexesByKind.scoreboard.length && !availableGameIndexesByKind.data.length) {
      setError("Every place is already filled. Replace a screenshot in its game if needed.");
      return;
    }
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;
    setMatching(true);
    setError("");
    setProgress({ message: "Reading the screens and the heroes…", value: 0 });
    try {
      const matched = await assignLocalBatchResultScreens({
        files,
        games,
        heroIcons,
        availableGameIndexesByKind,
        signal: controller.signal,
        onProgress: ({ message, progress: value }) => setProgress({ message, value: Math.max(0, Math.min(1, Number(value || 0))) }),
      });
      const assignmentBySlot = new Map(matched.assignments.map((assignment) => [`${assignment.gameIndex}:${assignment.kind}`, assignment]));
      setSlots((current) => current.map((slot) => {
        const scoreboardAssignment = assignmentBySlot.get(`${slot.gameIndex}:scoreboard`);
        const dataAssignment = assignmentBySlot.get(`${slot.gameIndex}:data`);
        if (!scoreboardAssignment && !dataAssignment) return slot;
        return {
          ...slot,
          ...(scoreboardAssignment ? { scoreboardFile: scoreboardAssignment.file, scoreboardMatchConfidence: scoreboardAssignment.confidence } : {}),
          ...(dataAssignment ? { dataFile: dataAssignment.file, dataMatchConfidence: dataAssignment.confidence } : {}),
          result: null,
          error: "",
          state: "waiting",
          applied: false,
        };
      }));
      if (matched.unmatched.length) {
        const details = matched.unmatched.map((item) => `${item.file.name || "Screenshot"}: ${item.reason}`).join(" ");
        setError(`${matched.assignments.length}/${files.length} screenshots found their game. ${details}`);
      }
      setProgress({ message: `Done: ${matched.assignments.length} of ${files.length} screenshots placed`, value: 1 });
    } catch (matchError) {
      if (!controller.signal.aborted) setError(matchError instanceof Error ? matchError.message : "The screenshots could not be matched to games.");
      else setProgress({ message: "", value: 0 });
    } finally {
      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
        setMatching(false);
      }
    }
  };

  const readySlots = slots.filter((slot) => slot.scoreboardFile && slot.dataFile && !validateLocalScannerDraft(games[slot.gameIndex]?.ourPicks || [], heroIcons));
  const busy = matching || scanning;

  const runBatchScan = async () => {
    const queue = slots.filter((slot) => slot.scoreboardFile && slot.dataFile);
    if (!queue.length) { setError("Add both screenshots to at least one game first."); return; }
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;
    setScanning(true);
    setError("");
    let completed = 0;
    let succeeded = 0;
    for (const queuedSlot of queue) {
      if (controller.signal.aborted) break;
      const game = games[queuedSlot.gameIndex];
      const draftError = validateLocalScannerDraft(game?.ourPicks || [], heroIcons);
      if (draftError) {
        setSlots((current) => current.map((slot) => slot.gameId === queuedSlot.gameId ? { ...slot, state: "error", error: draftError } : slot));
        completed += 1;
        continue;
      }
      setSlots((current) => current.map((slot) => slot.gameId === queuedSlot.gameId ? { ...slot, state: "scanning", error: "", applied: false } : slot));
      try {
        const result = await scanLocalResultScreens({
          scoreboardFile: queuedSlot.scoreboardFile,
          dataFile: queuedSlot.dataFile,
          picks: game.ourPicks || [],
          heroIcons,
          signal: controller.signal,
          onProgress: ({ message, progress: gameProgress }) => setProgress({ message: `Game ${queuedSlot.gameIndex + 1}/${games.length} · ${message}`, value: (completed + Math.max(0, Math.min(1, Number(gameProgress || 0)))) / queue.length }),
        });
        succeeded += 1;
        setSlots((current) => current.map((slot) => slot.gameId === queuedSlot.gameId ? { ...slot, result, state: "done", error: "" } : slot));
      } catch (scanError) {
        if (controller.signal.aborted) break;
        setSlots((current) => current.map((slot) => slot.gameId === queuedSlot.gameId ? { ...slot, state: "error", error: scanError instanceof Error ? scanError.message : "This game could not be scanned." } : slot));
      }
      completed += 1;
      setProgress({ message: `${completed} of ${queue.length} games read`, value: completed / queue.length });
    }
    if (!controller.signal.aborted) setProgress({ message: `Done: ${succeeded} of ${queue.length} games ready to check`, value: 1 });
    if (scanAbortRef.current === controller) scanAbortRef.current = null;
    setScanning(false);
  };

  const closeBatch = () => { scanAbortRef.current?.abort(); onClose(); };

  return (
    <section className="local-result-scanner local-scan-batch" aria-labelledby="local-scan-batch-title">
      <div className="local-scan-header"><div><h4 id="local-scan-batch-title">Scan all games of this session</h4><p>Choose the screenshots in any order. The scanner reads which screen it is and the five heroes, and puts each one with its game. Everything stays on this device.</p></div><button type="button" className="btn local-scan-close" onClick={closeBatch} aria-label="Close batch scanner"><X size={17} /></button></div>
      <ScreenshotInput id="batch-result-screenshots" label="Put the screenshots with their games" description="Choose all K/D/A and Damage screenshots together; the order does not matter." multiple onFiles={autoMatchFiles} disabled={busy} />
      <div className="local-scan-batch-games">
        {slots.map((slot) => {
          const game = games[slot.gameIndex];
          const draftError = validateLocalScannerDraft(game?.ourPicks || [], heroIcons);
          return (
            <div className={`local-scan-batch-game ${slot.state}`} key={slot.gameId}>
              <div className="local-scan-batch-game-title"><strong>Game {slot.gameIndex + 1}</strong><span>{slot.applied ? "Used" : slot.state === "done" ? "Ready to check" : slot.state === "scanning" ? "Scanning…" : slot.state === "error" ? "Needs attention" : slot.scoreboardFile && slot.dataFile ? "Ready to scan" : "Add 2 screenshots"}</span></div>
              {draftError && <div className="local-scan-alert error"><TriangleAlert size={15} /> <span>{draftError}</span></div>}
              <div className="local-scan-files"><ScreenshotInput id={`batch-scoreboard-${slot.gameId}`} label="K/D/A + Gold" description={slot.scoreboardMatchConfidence ? `Matched by its five heroes (${slot.scoreboardMatchConfidence}%)` : "K/D/A + Gold screen"} file={slot.scoreboardFile} onChange={(file) => updateSlotFile(slot.gameId, "scoreboardFile", file)} disabled={busy} /><ScreenshotInput id={`batch-data-${slot.gameId}`} label="Damage" description={slot.dataMatchConfidence ? `Matched by its five heroes (${slot.dataMatchConfidence}%)` : "Damage screen"} file={slot.dataFile} onChange={(file) => updateSlotFile(slot.gameId, "dataFile", file)} disabled={busy} /></div>
              {slot.error && <div className="local-scan-alert error"><TriangleAlert size={15} /> <span>{slot.error}</span></div>}
              {slot.result && <LocalScanResultReview result={slot.result} game={game} heroIcons={heroIcons} applied={slot.applied} applyLabel={slot.applied ? `Game ${slot.gameIndex + 1} filled in` : `Use these values for game ${slot.gameIndex + 1}`} onApply={(payload) => onApply(slot.gameIndex, payload)} onApplied={() => setSlots((current) => current.map((item) => item.gameId === slot.gameId ? { ...item, applied: true } : item))} />}
            </div>
          );
        })}
      </div>
      <div className="local-scan-actions"><button type="button" className={`btn local-scan-run${slots.some((slot) => slot.result && !slot.applied) ? "" : " primary"}`} onClick={runBatchScan} disabled={!readySlots.length || busy}>{busy ? <LoaderCircle className="local-scan-spinner" size={17} /> : <ScanLine size={17} />}{matching ? "Placing the screenshots…" : scanning ? "Scanning…" : `Scan ${readySlots.length} games`}</button>{busy && <button type="button" className="btn" onClick={() => scanAbortRef.current?.abort()}><X size={16} /> Stop</button>}</div>
      {(busy || progress.message) && <div className="local-scan-progress" aria-live="polite"><div><span>{progress.message}</span><strong>{Math.round(progress.value * 100)}%</strong></div><span className="local-scan-progress-track"><span style={{ width: `${Math.round(progress.value * 100)}%` }} /></span>{matching && <small>Nothing is uploaded. A screenshot that fits several games stays aside for you to place.</small>}</div>}
      {error && <div className="local-scan-alert error"><TriangleAlert size={16} /> <span>{error}</span></div>}
    </section>
  );
}
