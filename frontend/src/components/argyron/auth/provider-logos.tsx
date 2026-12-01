"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type AuthProviderId = "google" | "github" | "microsoft" | "aws";

/** Official multi-color Google "G" identity vector mark. */
export function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-[18px] w-[18px] shrink-0", className)}
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.25 0-6.01-2.2-6.99-5.16H1.01v3.14C3.05 21.21 7.24 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.01 14.01a7.21 7.21 0 0 1 0-4.02V6.85H1.01a12.01 12.01 0 0 0 0 10.3l4-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.79 1.01 6.85l4 3.14C5.99 6.95 8.75 4.75 12 4.75Z"
      />
    </svg>
  );
}

/** Official GitHub Invertocat emblem in crisp monochrome foreground. */
export function GitHubLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("h-[18px] w-[18px] shrink-0 text-white", className)}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 0.3C5.37 0.3 0 5.67 0 12.3c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12.3c0-6.63-5.37-12-12-12Z"
      />
    </svg>
  );
}

/** Official 4-quadrant Microsoft color grid emblem. */
export function MicrosoftLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-[17px] w-[17px] shrink-0", className)}
      aria-hidden="true"
    >
      <rect x="1.5" y="1.5" width="9.75" height="9.75" fill="#F25022" />
      <rect x="12.75" y="1.5" width="9.75" height="9.75" fill="#7FBA00" />
      <rect x="1.5" y="12.75" width="9.75" height="9.75" fill="#00A4EF" />
      <rect x="12.75" y="12.75" width="9.75" height="9.75" fill="#FFB900" />
    </svg>
  );
}

/** Official Amazon Web Services (AWS) wordmark + signature orange smile arrow. */
export function AwsSsoLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 38 22"
      className={cn("h-[16px] w-[26px] shrink-0", className)}
      aria-hidden="true"
    >
      <path
        fill="#FFFFFF"
        d="M10.72 9.48c0 .44.05.8.14 1.06.1.26.23.54.4.84.06.1.09.2.09.28 0 .12-.07.24-.22.35l-.73.49c-.1.07-.2.11-.3.11-.12 0-.24-.06-.36-.17a3.4 3.4 0 0 1-.43-.56c-.12-.2-.24-.44-.38-.72-.94 1.11-2.12 1.66-3.54 1.66-1.01 0-1.82-.29-2.42-.86-.6-.57-.9-1.33-.9-2.29 0-1.02.36-1.84 1.09-2.47.72-.63 1.7-.94 2.91-.94.4 0 .82.03 1.25.09.43.06.88.16 1.35.28V5.74c0-.97-.2-1.65-.61-2.04-.41-.39-1.1-.59-2.08-.59-.45 0-.91.05-1.38.16-.47.11-.93.26-1.38.44-.21.09-.36.15-.45.17-.09.02-.15.04-.19.04-.17 0-.25-.12-.25-.37v-.58c0-.2.03-.34.09-.43.06-.09.18-.18.36-.27.45-.23.99-.42 1.61-.57.62-.15 1.29-.23 2-.23 1.53 0 2.65.35 3.37 1.04.72.69 1.08 1.74 1.08 3.15v4.14h-.01Zm-4.96 1.85c.4 0 .81-.07 1.24-.22.43-.15.81-.41 1.14-.79.2-.23.34-.49.42-.78.08-.29.12-.63.12-1.04v-.5c-.35-.09-.71-.16-1.09-.2-.38-.04-.75-.07-1.11-.07-.79 0-1.38.16-1.76.47-.38.31-.58.75-.58 1.32 0 .54.14.95.42 1.22.28.27.68.41 1.2.41v.18ZM15.53 12.54c-.22 0-.37-.04-.46-.12-.09-.08-.18-.24-.25-.48L12.1 2.97c-.08-.25-.11-.42-.11-.51 0-.2.1-.31.31-.31h1.14c.23 0 .39.04.48.12.09.08.17.24.24.48l1.94 7.64 1.8-7.64c.06-.24.13-.4.24-.48.1-.08.26-.12.49-.12h.93c.23 0 .39.04.48.12.09.08.17.24.24.48l1.82 7.73 2-7.73c.08-.24.16-.4.25-.48.09-.08.25-.12.46-.12h1.08c.21 0 .32.1.32.31 0 .06-.01.13-.03.21s-.05.18-.09.3l-2.79 8.97c-.08.24-.16.4-.25.48-.09.08-.24.12-.46.12h-.99c-.23 0-.39-.04-.49-.13-.1-.09-.18-.25-.23-.49l-1.79-7.45-1.78 7.44c-.06.24-.14.41-.23.49-.09.09-.26.13-.49.13h-.99v.01Zm14.1.24c-.68 0-1.36-.08-2.02-.23-.66-.15-1.17-.32-1.53-.51-.22-.12-.36-.24-.42-.36a.93.93 0 0 1-.08-.39v-.6c0-.25.09-.37.27-.37.07 0 .14.01.21.04.07.03.18.08.31.13.42.19.89.34 1.39.44.5.1 1 .15 1.5.15.79 0 1.41-.14 1.84-.41.43-.27.65-.66.65-1.17 0-.34-.11-.63-.33-.86-.22-.23-.63-.44-1.24-.64l-1.78-.56c-.9-.28-1.56-.69-1.99-1.23-.43-.54-.64-1.15-.64-1.83 0-.53.11-1 .33-1.41.22-.41.52-.76.9-1.05.38-.29.81-.51 1.31-.66.5-.15 1.03-.22 1.59-.22.28 0 .56.02.84.05.28.03.55.08.81.14.25.06.48.13.71.21.22.08.4.16.53.24.18.1.31.21.39.32.08.11.12.26.12.44v.56c0 .25-.09.38-.27.38-.1 0-.25-.05-.46-.15-.69-.32-1.47-.48-2.34-.48-.72 0-1.28.12-1.68.35-.4.24-.6.6-.6 1.1 0 .34.12.63.36.87.24.24.69.46 1.35.68l1.74.56c.89.28 1.53.67 1.93 1.17.4.5.6 1.09.6 1.77 0 .54-.11 1.03-.34 1.46-.23.43-.55.8-.95 1.1-.4.31-.88.54-1.43.7-.57.15-1.18.23-1.83.23Z"
      />
      <path
        fill="#FF9900"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M32.42 17.56C28.58 20.4 23 21.9 18.2 21.9c-6.73 0-12.79-2.49-17.37-6.63-.36-.33-.04-.77.39-.52 4.94 2.88 11.05 4.61 17.37 4.61 4.26 0 8.95-.88 13.26-2.71.65-.28 1.2.43.57.91Z"
      />
      <path
        fill="#FF9900"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M34.03 15.72c-.49-.63-3.25-.3-4.49-.15-.38.05-.44-.28-.09-.52 2.2-1.55 5.8-1.1 6.22-.58.42.52-.11 4.13-2.17 5.85-.32.27-.62.13-.48-.22.46-1.15 1.5-3.75 1.01-4.38Z"
      />
    </svg>
  );
}

export function ProviderLogo({
  provider,
  className,
}: {
  provider: AuthProviderId;
  className?: string;
}) {
  switch (provider) {
    case "google":
      return <GoogleLogo className={className} />;
    case "github":
      return <GitHubLogo className={className} />;
    case "microsoft":
      return <MicrosoftLogo className={className} />;
    case "aws":
      return <AwsSsoLogo className={className} />;
  }
}

export interface ProviderOption {
  id: AuthProviderId;
  label: string;
}

export function ProviderAuthGrid({
  providers,
  loadingProvider,
  onSelectProvider,
}: {
  providers: ProviderOption[];
  loadingProvider?: AuthProviderId | null;
  onSelectProvider: (provider: AuthProviderId) => void;
}) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {providers.map((item, idx) => {
        const isLoading = loadingProvider === item.id;
        const spanLastOdd =
          providers.length % 2 === 1 && idx === providers.length - 1;
        return (
          <button
            key={item.id}
            type="button"
            disabled={Boolean(loadingProvider)}
            onClick={() => onSelectProvider(item.id)}
            className={cn(
              "group relative flex h-11 items-center justify-center gap-2 rounded-xl border border-[#84b3ff]/20 bg-[#070f25]/88 px-3 text-[12.5px] font-medium text-[#e5eeff] whitespace-nowrap transition-all duration-200 hover:-translate-y-px hover:border-[#9ec4ff]/45 hover:bg-[#0e1b3f] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7cb3ff]/60 disabled:opacity-60 cursor-pointer",
              spanLastOdd && "sm:col-span-2"
            )}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#93c5fd]" />
            ) : (
              <ProviderLogo provider={item.id} />
            )}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
