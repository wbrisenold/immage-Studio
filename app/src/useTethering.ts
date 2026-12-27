// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors

// Tethering camera state: USB/GPhoto device discovery, pairing, and the
// camera reference used by the tether panel. Extracted from App.tsx so the
// shell component is not responsible for camera lifecycle details.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { commands, type CameraRef, type GphotoDevice } from "./commands";
import { type OmTransport, useOmPairing } from "./TetheringPrefs";
import { settings } from "./settings";

const USB_CAMERA_REF: CameraRef = { driver: "Om", connection: { kind: "usb" } };
const gphotoDeviceKey = ({ model, port }: GphotoDevice) => JSON.stringify([model, port]);

export type RightMode = "adjust" | "presets" | "masks" | "heal" | "zones" | "film" | "negative" | "print" | "tether";

export type TetheringResult = {
  tethering: boolean;
  setTethering: (v: boolean) => void;
  omTransport: OmTransport;
  setOmTransport: (v: OmTransport) => void;
  otherCamerasSupported: boolean;
  cameraSource: "om" | "gphoto";
  setCameraSource: (v: "om" | "gphoto") => void;
  gphotoDevices: GphotoDevice[];
  gphotoSelection: string;
  setGphotoSelection: (v: string) => void;
  gphotoScan: number;
  setGphotoScan: (v: number) => void;
  gphotoStatus: "scanning" | "ready" | "error";
  tetherPanel: boolean;
  tetherPanelRef: React.RefObject<boolean>;
  cameraPanelVisible: boolean;
  cameraRef: CameraRef | null;
  activeUsbCamera: CameraRef | null;
};

export function useTethering(
  rightMode: RightMode,
  cropping: boolean,
  layoutRight: boolean,
  grid: boolean,
): TetheringResult {
  const [tethering, setTethering] = useState(() =>
    settings.get("immage.tethering") === "1",
  );
  const [omTransport, setOmTransport] = useState<OmTransport>(() =>
    settings.get("immage.omTransport") === "wifi" ? "wifi" : "usb",
  );
  const omCamera = useOmPairing(tethering);
  const [otherCamerasSupported, setOtherCamerasSupported] = useState(false);
  const [cameraSource, setCameraSource] = useState<"om" | "gphoto">("om");
  const [gphotoDevices, setGphotoDevices] = useState<GphotoDevice[]>([]);
  const [gphotoSelection, setGphotoSelection] = useState("");
  const [gphotoScan, setGphotoScan] = useState(0);
  const [gphotoStatus, setGphotoStatus] = useState<"scanning" | "ready" | "error">(
    "scanning",
  );

  const tetherPanel = tethering && rightMode === "tether" && !cropping;
  const tetherPanelRef = useRef(tetherPanel);
  tetherPanelRef.current = tetherPanel;

  const cameraPanelVisible = layoutRight && (!grid || rightMode === "print") && tetherPanel;
  const gphotoActive = otherCamerasSupported && cameraSource === "gphoto";
  const gphotoDevice =
    gphotoStatus === "ready"
      ? gphotoDevices.find((device) => gphotoDeviceKey(device) === gphotoSelection)
      : undefined;

  const cameraRef = useMemo<CameraRef | null>(() => {
    if (gphotoActive) {
      return gphotoDevice
        ? { driver: "Gphoto", model: gphotoDevice.model, port: gphotoDevice.port }
        : null;
    }
    if (omTransport === "usb") return USB_CAMERA_REF;
    return omCamera.pairing
      ? { driver: "Om", connection: { kind: "wifi", ...omCamera.pairing } }
      : null;
  }, [gphotoActive, gphotoDevice, omTransport, omCamera.pairing]);

  useEffect(() => {
    if (!tethering) return;
    let active = true;
    void commands
      .omUsbPairingSupported()
      .then((value) => {
        if (active) setOtherCamerasSupported(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tethering]);

  useEffect(() => {
    if (!cameraPanelVisible || !gphotoActive) {
      setGphotoStatus("scanning");
      return;
    }
    let active = true;
    setGphotoStatus("scanning");
    void commands
      .cameraDiscover()
      .then((devices) => {
        if (!active) return;
        setGphotoDevices(devices);
        setGphotoSelection(
          (previous) =>
            previous || (devices.length === 1 ? gphotoDeviceKey(devices[0]) : ""),
        );
        setGphotoStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setGphotoDevices([]);
        setGphotoStatus("error");
      });
    return () => {
      active = false;
    };
  }, [cameraPanelVisible, gphotoActive, gphotoScan]);

  const activeUsbCamera =
    cameraPanelVisible && !gphotoActive && omTransport === "usb"
      ? USB_CAMERA_REF
      : null;

  useEffect(() => {
    if (!activeUsbCamera) return;
    return () => {
      void commands.cameraRelease(activeUsbCamera).catch(() => {});
    };
  }, [activeUsbCamera]);

  return {
    tethering,
    setTethering,
    omTransport,
    setOmTransport,
    otherCamerasSupported,
    cameraSource,
    setCameraSource,
    gphotoDevices,
    gphotoSelection,
    setGphotoSelection,
    gphotoScan,
    setGphotoScan,
    gphotoStatus,
    tetherPanel,
    tetherPanelRef,
    cameraPanelVisible,
    cameraRef,
    activeUsbCamera,
  };
}
