"use client";

import { useEffect } from "react";
import Clarity from "@microsoft/clarity";

const DEFAULT_CLARITY_PROJECT_ID = "wuhd7i80p4";

export default function ClarityInit() {
  useEffect(() => {
    const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID || DEFAULT_CLARITY_PROJECT_ID;

    if (!projectId) {
      return;
    }

    try {
      Clarity.init(projectId);
    } catch (error) {
      console.error("[ClarityInit] Failed to initialize Microsoft Clarity:", error);
    }
  }, []);

  return null;
}