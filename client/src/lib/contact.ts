/**
 * Centralized WhatsApp contact numbers for Gustafta.
 *
 * Runtime values come only from GET /api/config/contact, backed by system_config.
 * Missing, partial, stale, or failed configuration never falls back to a number.
 */
import { useQuery } from "@tanstack/react-query";

const UNAVAILABLE_LINK = "#wa-contact-unavailable";

// Compatibility exports for non-hook consumers; intentionally contain no number.
export const WA_CONTACT_NUMBER = "";
export const WA_CONTACT_NUMBER_2 = "";

/** Display format (leading 0, Indonesian style) */
export const WA_CONTACT_DISPLAY: string = WA_CONTACT_NUMBER.replace(/^62/, "0");
export const WA_CONTACT_DISPLAY_2: string = WA_CONTACT_NUMBER_2.replace(/^62/, "0");

/** Base wa.me deep-links (no message text) */
export const WA_CONTACT_LINK = UNAVAILABLE_LINK;
export const WA_CONTACT_LINK_2 = UNAVAILABLE_LINK;

/**
 * Build a wa.me deep-link with an optional pre-filled message.
 * Without a live configured contact, returns a sentinel link that the UI hides.
 */
export function waLink(text?: string, secondary = false): string {
  const base = secondary ? WA_CONTACT_LINK_2 : WA_CONTACT_LINK;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

// ── Runtime hook ─────────────────────────────────────────────────────────────

export interface ContactNumbers {
  primary: string;
  secondary: string;
  display: string;
  display2: string;
  link: string;
  link2: string;
  waLink: (text?: string, secondary?: boolean) => string;
  isConfigured: boolean;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Revalidate the DB-backed contact before exposing any phone number or CTA.
 */
export function useContactNumbers(): ContactNumbers {
  const query = useQuery<{ configured: boolean; primary: string; secondary: string }>({
    queryKey: ["/api/config/contact"],
    queryFn: async () => {
      const response = await fetch("/api/config/contact", { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("Kontak WhatsApp belum tersedia.");
      return response.json();
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const ready = Boolean(query.data?.configured && !query.isFetching && !query.isError);
  const primary = ready ? query.data?.primary ?? "" : "";
  const secondary = ready ? query.data?.secondary ?? "" : "";
  const isConfigured = Boolean(ready && primary && secondary);
  const display = primary.replace(/^62/, "0");
  const display2 = secondary.replace(/^62/, "0");
  const link = isConfigured ? `https://wa.me/${primary}` : UNAVAILABLE_LINK;
  const link2 = isConfigured ? `https://wa.me/${secondary}` : UNAVAILABLE_LINK;

  return {
    primary,
    secondary,
    display,
    display2,
    link,
    link2,
    waLink: (text?: string, sec = false) => {
      const base = sec ? link2 : link;
      return text ? `${base}?text=${encodeURIComponent(text)}` : base;
    },
    isConfigured,
    isLoading: query.isLoading || query.isFetching,
    isError: query.isError,
  };
}
