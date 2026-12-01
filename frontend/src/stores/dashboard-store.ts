"use client";

import { create } from "zustand";
import type {
  DashboardRegionFilter,
  DashboardTimeframe,
} from "@/types/dashboard";

export interface WorkspaceOption {
  id: string;
  name: string;
  environment: string;
  awsAccountLabel: string;
}

export const DEFAULT_WORKSPACES: WorkspaceOption[] = [
  {
    id: "argyron-primary",
    name: "Primary Organization Workspace",
    environment: "Phase 1 · Identity Active",
    awsAccountLabel: "AWS: Not Connected",
  },
  {
    id: "aws-sandbox-pending",
    name: "Production Cloud Boundary",
    environment: "Read-Only Target Slot",
    awsAccountLabel: "Awaiting IAM Role",
  },
];

interface DashboardState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  activeOrganizationId: string | null;
  selectedWorkspaceId: string;
  timeframe: DashboardTimeframe;
  regionFilter: DashboardRegionFilter;
  searchModalOpen: boolean;
  awsConnectModalOpen: boolean;
  notificationsOpen: boolean;
  helpModalOpen: boolean;
  devSimulatedMode: boolean;

  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setActiveOrganizationId: (id: string | null) => void;
  setSelectedWorkspaceId: (id: string) => void;
  setTimeframe: (timeframe: DashboardTimeframe) => void;
  setRegionFilter: (region: DashboardRegionFilter) => void;
  setSearchModalOpen: (open: boolean) => void;
  setAwsConnectModalOpen: (open: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  setHelpModalOpen: (open: boolean) => void;
  toggleDevSimulatedMode: () => void;
  resetOverlays: () => void;
}

const isDevEnvironment = process.env.NODE_ENV === "development";

export const useDashboardStore = create<DashboardState>((set) => ({
  sidebarCollapsed: false,
  mobileNavOpen: false,
  activeOrganizationId: null,
  selectedWorkspaceId: DEFAULT_WORKSPACES[0].id,
  timeframe: "30d",
  regionFilter: "all",
  searchModalOpen: false,
  awsConnectModalOpen: false,
  notificationsOpen: false,
  helpModalOpen: false,
  devSimulatedMode: false,

  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setActiveOrganizationId: (activeOrganizationId) =>
    set({ activeOrganizationId }),
  setSelectedWorkspaceId: (selectedWorkspaceId) => set({ selectedWorkspaceId }),
  setTimeframe: (timeframe) => set({ timeframe }),
  setRegionFilter: (regionFilter) => set({ regionFilter }),
  setSearchModalOpen: (searchModalOpen) => set({ searchModalOpen }),
  setAwsConnectModalOpen: (awsConnectModalOpen) =>
    set({ awsConnectModalOpen }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
  setHelpModalOpen: (helpModalOpen) => set({ helpModalOpen }),
  toggleDevSimulatedMode: () =>
    set((state) => ({
      devSimulatedMode: isDevEnvironment ? !state.devSimulatedMode : false,
    })),
  resetOverlays: () =>
    set({
      mobileNavOpen: false,
      searchModalOpen: false,
      awsConnectModalOpen: false,
      notificationsOpen: false,
      helpModalOpen: false,
    }),
}));
