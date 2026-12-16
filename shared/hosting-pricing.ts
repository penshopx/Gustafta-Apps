export interface HostingPeriod {
  key: string;
  name: string;
  price: string;
  priceNum: number;
  period: string;
  duration: string;
  savings?: string;
}

// Displayed on the existing hosting cards; server entitlement parity must be
// checked before any checkout is allowed.
export const HOSTING_MARKETING_MESSAGE_QUOTA = 5000;

/**
 * Public hosting price labels. Server checkout compares these amounts with
 * provider order amounts and refuses any plan whose values do not match.
 */
export const HOSTING_PERIODS: HostingPeriod[] = [
  { key: "monthly_1", name: "1 Bulan", price: "Rp 199.000", priceNum: 199000, period: "/bulan", duration: "1 Bulan" },
  { key: "monthly_3", name: "3 Bulan", price: "Rp 299.000", priceNum: 299000, period: "/3 bulan", duration: "3 Bulan", savings: "Hemat Rp 298.000" },
  { key: "monthly_6", name: "6 Bulan", price: "Rp 999.000", priceNum: 999000, period: "/6 bulan", duration: "6 Bulan", savings: "Hemat Rp 195.000" },
  { key: "monthly_12", name: "12 Bulan", price: "Rp 1.999.000", priceNum: 1999000, period: "/tahun", duration: "12 Bulan", savings: "Hemat Rp 389.000" },
];
