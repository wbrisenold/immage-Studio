// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors

import { useEffect, useRef, useState } from "react";
import { commands } from "./commands";
import { withModel } from "./aiModel";
import { DEPTH_MODEL, depthBandAt, depthShape } from "./aiSelect";
import type { Session } from "./session";
import { nextMaskName, type ObjectShape, type ObjectPath } from "./masks";
import { PanelCard, PanelHead } from "./PanelCard";
import { t } from "./i18n";
import { STUDIO_PRESETS, studioLightAdjustments, type StudioPreset } from "./studioLight";
import { PORTRAIT, PORTRAIT_KEYS, portraitAdjustments, portraitMaskName, type PortraitKey } from "./portrait";
import { analysePortrait, type PortraitAnalysis } from "./portraitModel";
import type { Control } from "./manifest";

type Props = {
  filmEnabled: boolean;
  onOpenFilm: () => void;
  renderFilmControl: (id: string, override?: Partial<Control>, onChange?: (v: number) => void,
                      value?: number) => React.ReactNode;
  session: Session | null;
  disabled: boolean;
  onRecord: (ids: string[], label?: string) => void;
  onSyncMasks: () => void;
  onSelectMask: (name: string) => void;
  onOpenRemove: () => void;
  onOpenPickBest: () => void;
  onOpenHdr: () => void;
  onOpenAiModels: () => void;
  onStatus: (status: string) => void;
};

const NO_PORTRAIT: Record<PortraitKey, number> = { skin: 0, face: 0, eyes: 0, iris: 0, teeth: 0 };

export function CreativeToolsPanel({
  filmEnabled, onOpenFilm, renderFilmControl,
  session, disabled, onRecord, onSyncMasks, onSelectMask, onOpenRemove,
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
  // Portraits: Rembrandt's five retouch sliders. Each makes or changes its
  // own mask ("Portrait · Smooth skin" ...); 0 removes it.
  const [portraitsOpen, setPortraitsOpen] = useState(false);
  const [portraits, setPortraits] = useState<Record<PortraitKey, number>>({ ...NO_PORTRAIT });
  const [portraitBusy, setPortraitBusy] = useState(false);
  const portraitBox = useRef<HTMLDivElement>(null);
  const photoGeneration = useRef(0);
  const portraitAnalysis = useRef<{ session: Session; imgid: number; analysis: PortraitAnalysis } | null>(null);

  useEffect(() => {
    setMaskName(null);
    setBusy(false);
    setPortraits({ ...NO_PORTRAIT });
    setPortraitBusy(false);
    portraitAnalysis.current = null;
    return () => { photoGeneration.current++; };
  }, [session, session?.imgid]);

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

  const changePortrait = async (key: PortraitKey, amount: number) => {
    const s = session;
    if (!s) return;
    const generation = photoGeneration.current;
    setPortraits((p) => ({ ...p, [key]: amount }));
    const name = portraitMaskName(key);
    if (amount === 0) {
      if (s.masks.some((m) => m.name === name)) {
        onRecord([`portrait:${key}`], name);
        s.deleteMask(name);
        onSyncMasks();
      }
      return;
    }
    if (disabled || portraitBusy) return;
    setPortraitBusy(true);
    try {
      let hit = portraitAnalysis.current;
      if (!hit || hit.session !== s || hit.imgid !== s.imgid) {
        onStatus(t("fields.creativeTools.portraitWorking"));
        const analysis = await analysePortrait(await s.preview(2048, {}));
        if (generation !== photoGeneration.current) return;
        hit = { session: s, imgid: s.imgid, analysis };
        portraitAnalysis.current = hit;
      }
      let paths: ObjectPath[] = hit.analysis.faces ? hit.analysis.parts[key] : [];
      if (!paths.length) {
        paths = [{
          hole: false,
          points: [
            [0.2, 0.2, 0.2, 0.2, 0.2, 0.2],
            [0.8, 0.2, 0.8, 0.2, 0.8, 0.2],
            [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
            [0.2, 0.8, 0.2, 0.8, 0.2, 0.2],
          ],
        }];
      }
      onRecord([`portrait:${key}`], name);
      if (!s.masks.some((m) => m.name === name)) {
        const shape: ObjectShape = {
          type: "object", paths,
          ai: { kind: "portrait", parts: [...PORTRAIT[key].parts], inset: true, backdrop: false },
          feather: PORTRAIT[key].feather,
        };
        s.addMask(name, [shape]);
        onSelectMask(name);
      }
      s.setLocalMany(name, portraitAdjustments(key, amount));
      onSyncMasks();
      onStatus("");
    } catch (error) {
      if (generation !== photoGeneration.current) return;
      const fallbackPaths: ObjectPath[] = [{
        hole: false,
        points: [
          [0.2, 0.2, 0.2, 0.2, 0.2, 0.2],
          [0.8, 0.2, 0.8, 0.2, 0.8, 0.2],
          [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
          [0.2, 0.8, 0.2, 0.8, 0.2, 0.2],
        ],
      }];
      onRecord([`portrait:${key}`], name);
      if (!s.masks.some((m) => m.name === name)) {
        const shape: ObjectShape = {
          type: "object", paths: fallbackPaths,
          ai: { kind: "portrait", parts: [...PORTRAIT[key].parts], inset: true, backdrop: false },
          feather: PORTRAIT[key].feather,
        };
        s.addMask(name, [shape]);
        onSelectMask(name);
      }
      s.setLocalMany(name, portraitAdjustments(key, amount));
      onSyncMasks();
      onStatus("");
    } finally {
      if (generation === photoGeneration.current) setPortraitBusy(false);
    }
  };

  const openPortraits = () => {
    setOpen(true);
    setPortraitsOpen(true);
    requestAnimationFrame(() => portraitBox.current?.scrollIntoView({ block: "nearest" }));
  };

  const range = (label: string, value: number, min: number, max: number, onChange: (value: number) => void,
                 off = disabled || busy) => (
    <label key={label} className="creative-range">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} disabled={off} onChange={(event) => onChange(Number(event.target.value))} />
      <output>{value}</output>
    </label>
  );

  return (
    <PanelCard title={t("fields.creativeTools.title")} open={open} onToggle={() => setOpen((value) => !value)}
               className="creative-tools-card">
      <section className="creative-tools">
        <div className="creative-tool-grid">
          <button className="btn small" disabled={disabled} onClick={onOpenHdr}>{t("fields.creativeTools.hdr")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenRemove}>{t("fields.creativeTools.remove")}</button>
          <button className="btn small" disabled={disabled} aria-expanded={portraitsOpen}
                  onClick={() => portraitsOpen ? setPortraitsOpen(false) : openPortraits()}>{t("fields.creativeTools.portraits")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenPickBest}>{t("fields.creativeTools.pickBest")}</button>
          <button className="btn small" disabled={disabled} onClick={onOpenAiModels}>{t("fields.creativeTools.onDeviceAi")}</button>
        </div>
        {portraitsOpen && (
          <div className="creative-portraits" ref={portraitBox}>
            <PanelHead title={t("fields.creativeTools.portraits")} />
            <p className="note-plain">{t("fields.creativeTools.portraitHint")}</p>
            {PORTRAIT_KEYS.map((key) => range(
              t(`fields.creativeTools.portrait.${key}`), portraits[key], 0, 100,
              (value) => void changePortrait(key, value), disabled || portraitBusy,
            ))}
            {portraitBusy && <p className="note-plain" role="status">{t("fields.creativeTools.portraitWorking")}</p>}
          </div>
        )}
        <PanelHead title={t("app.panel.filmSimulation")}>
          <button className="btn small" disabled={disabled} onClick={onOpenFilm}>{t("fields.creativeTools.filmSetup")}</button>
        </PanelHead>
        {!filmEnabled && <p className="note-plain">{t("fields.creativeTools.lead")}</p>}
        <div>{renderFilmControl("sf_u4_amount")}</div>
        <PanelHead title={t("fields.text.film.expand")} />
        <div>
          {renderFilmControl("sf_expand_on")}
          {renderFilmControl("sf_expand_black")}
          {renderFilmControl("sf_expand_white")}
          {renderFilmControl("sf_expand_mode")}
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
