// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors

import { useEffect, useState } from "react";
import { commands } from "./commands";
import { withModel } from "./aiModel";
import { DEPTH_MODEL, depthBandAt, depthShape } from "./aiSelect";
import type { Session } from "./session";
import { nextMaskName, type ObjectShape } from "./masks";
import { PanelCard, PanelHead } from "./PanelCard";
import { t } from "./i18n";
import { STUDIO_PRESETS, studioLightAdjustments, type StudioPreset } from "./studioLight";

type Props = {
  session: Session | null;
  disabled: boolean;
  onRecord: (ids: string[], label?: string) => void;
  onSyncMasks: () => void;
  onSelectMask: (name: string) => void;
  onOpenRemove: () => void;
  onOpenPortraits: () => void;
  onOpenPickBest: () => void;
  onOpenHdr: () => void;
  onOpenAiModels: () => void;
  onStatus: (status: string) => void;
};

export function CreativeToolsPanel({
  session, disabled, onRecord, onSyncMasks, onSelectMask, onOpenRemove, onOpenPortraits,
  onOpenPickBest, onOpenHdr, onOpenAiModels, onStatus,
}: Props) {
  const [open, setOpen] = useState(true);
  const [preset, setPreset] = useState<StudioPreset>("soft");
  const [strength, setStrength] = useState(65);
  const [direction, setDirection] = useState(0);
  const [fill, setFill] = useState(25);
  const [rim, setRim] = useState(15);
  const [backdrop, setBackdrop] = useState(20);
  const [warmth, setWarmth] = useState(20);
  const [busy, setBusy] = useState(false);
  const [maskName, setMaskName] = useState<string | null>(null);

  useEffect(() => {
    setMaskName(null);
    setBusy(false);
  }, [session?.imgid]);

  const updateStudioMask = async () => {
    if (!session || busy) return;
    setBusy(true);
    try {
      const name = maskName && session.masks.some((mask) => mask.name === maskName)
        ? maskName : null;
      let target = name;
      const generated: { value: { paths: ObjectShape["paths"]; depth: [number, number] } | null } = { value: null };
      await withModel(DEPTH_MODEL, async () => {
        if (!target) {
          const depth = depthBandAt(await commands.aiDepth(256), 0.5, 0.45);
          const paths = await commands.aiMask("depth", depth, null, null, null) as ObjectShape["paths"];
          target = nextMaskName(session.masks, t("fields.creativeTools.studioLight"));
          generated.value = { paths, depth };
        }
      });
      if (!target) throw new Error("studio-light-mask-missing");
      onRecord([`studio-light:${target}`], t("fields.creativeTools.studioLight"));
      if (generated.value) session.addMask(target, [depthShape(generated.value.paths, generated.value.depth)]);
      session.setLocalMany(target, studioLightAdjustments(preset, strength, direction, fill, rim, backdrop, warmth));
      session.setOpacity(target, Math.max(0, Math.min(100, strength)));
      setMaskName(target);
      onSelectMask(target);
      onSyncMasks();
      onStatus("");
    } catch (error) {
      onStatus(t("app.status.aiMaskError", { error }));
    } finally {
      setBusy(false);
    }
  };

  const range = (label: string, value: number, min: number, max: number, onChange: (value: number) => void) => (
    <label className="creative-range">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <output>{value}</output>
    </label>
  );

  return (
    <PanelCard title={t("fields.creativeTools.title")} open={open} onToggle={() => setOpen((value) => !value)}
               className="creative-tools-card">
      <section className="creative-tools">
        <p className="note-plain">{t("fields.creativeTools.lead")}</p>
        <div className="creative-tool-grid">
          <button className="btn small" disabled={disabled} onClick={onOpenHdr}>{t("fields.creativeTools.hdr")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenRemove}>{t("fields.creativeTools.remove")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenPortraits}>{t("fields.creativeTools.portraits")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenPickBest}>{t("fields.creativeTools.pickBest")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenAiModels}>{t("fields.creativeTools.onDeviceAi")}</button>
        </div>
        <PanelHead title={t("fields.creativeTools.studioLight")} />
        <p className="note-plain">{t("fields.creativeTools.studioLightHint")}</p>
        <div className="creative-presets" role="group" aria-label={t("fields.creativeTools.presets")}>
          {STUDIO_PRESETS.map((item) => (
            <button key={item} type="button" className={`btn small${preset === item ? " primary" : ""}`}
                    disabled={disabled || busy} onClick={() => setPreset(item)}>
              {t(`fields.creativeTools.preset.${item}`)}
            </button>
          ))}
        </div>
        {range(t("fields.creativeTools.strength"), strength, 0, 100, setStrength)}
        {range(t("fields.creativeTools.direction"), direction, -100, 100, setDirection)}
        {range(t("fields.creativeTools.fill"), fill, 0, 100, setFill)}
        {range(t("fields.creativeTools.rim"), rim, 0, 100, setRim)}
        {range(t("fields.creativeTools.backdrop"), backdrop, 0, 100, setBackdrop)}
        {range(t("fields.creativeTools.warmth"), warmth, 0, 100, setWarmth)}
        <button className="btn primary" disabled={disabled || busy} onClick={() => void updateStudioMask()}>
          {busy ? t("fields.creativeTools.working") : t("fields.creativeTools.apply")}
        </button>
        <p className="note-plain">{t("fields.creativeTools.modelNote")}</p>
      </section>
    </PanelCard>
  );
}
