export interface BirthPlacePreset {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export const BIRTH_PLACE_PRESETS: BirthPlacePreset[] = [
  { name: "New Delhi, India", latitude: 28.6139, longitude: 77.2090, timezone: "Asia/Kolkata" },
  { name: "Mumbai, Maharashtra, India", latitude: 19.0760, longitude: 72.8777, timezone: "Asia/Kolkata" },
  { name: "Hyderabad, Telangana, India", latitude: 17.3850, longitude: 78.4867, timezone: "Asia/Kolkata" },
  { name: "Vijayawada, Andhra Pradesh, India", latitude: 16.5062, longitude: 80.6480, timezone: "Asia/Kolkata" },
  { name: "Visakhapatnam, Andhra Pradesh, India", latitude: 17.6868, longitude: 83.2185, timezone: "Asia/Kolkata" },
  { name: "Tirupati, Andhra Pradesh, India", latitude: 13.6288, longitude: 79.4192, timezone: "Asia/Kolkata" },
  { name: "Narsipatnam, Andhra Pradesh, India", latitude: 17.6674, longitude: 82.6128, timezone: "Asia/Kolkata" },
  { name: "Tuni, Andhra Pradesh, India", latitude: 17.3568, longitude: 82.5466, timezone: "Asia/Kolkata" },
  { name: "Rajahmundry, Andhra Pradesh, India", latitude: 17.0005, longitude: 81.8040, timezone: "Asia/Kolkata" },
  { name: "Kakinada, Andhra Pradesh, India", latitude: 16.9891, longitude: 82.2475, timezone: "Asia/Kolkata" },
  { name: "Guntur, Andhra Pradesh, India", latitude: 16.3067, longitude: 80.4365, timezone: "Asia/Kolkata" },
  { name: "Nellore, Andhra Pradesh, India", latitude: 14.4426, longitude: 79.9865, timezone: "Asia/Kolkata" },
  { name: "Kurnool, Andhra Pradesh, India", latitude: 15.8281, longitude: 78.0373, timezone: "Asia/Kolkata" },
  { name: "Warangal, Telangana, India", latitude: 17.9689, longitude: 79.5941, timezone: "Asia/Kolkata" },
  { name: "Bengaluru, Karnataka, India", latitude: 12.9716, longitude: 77.5946, timezone: "Asia/Kolkata" },
  { name: "Chennai, Tamil Nadu, India", latitude: 13.0827, longitude: 80.2707, timezone: "Asia/Kolkata" },
  { name: "Kolkata, West Bengal, India", latitude: 22.5726, longitude: 88.3639, timezone: "Asia/Kolkata" },
  { name: "Pune, Maharashtra, India", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" },
  { name: "Ahmedabad, Gujarat, India", latitude: 23.0225, longitude: 72.5714, timezone: "Asia/Kolkata" },
  { name: "Jaipur, Rajasthan, India", latitude: 26.9124, longitude: 75.7873, timezone: "Asia/Kolkata" },
  { name: "Lucknow, Uttar Pradesh, India", latitude: 26.8467, longitude: 80.9462, timezone: "Asia/Kolkata" },
  { name: "Varanasi, Uttar Pradesh, India", latitude: 25.3176, longitude: 82.9739, timezone: "Asia/Kolkata" },
  { name: "Patna, Bihar, India", latitude: 25.5941, longitude: 85.1376, timezone: "Asia/Kolkata" },
  { name: "Bhubaneswar, Odisha, India", latitude: 20.2961, longitude: 85.8245, timezone: "Asia/Kolkata" },
  { name: "Kochi, Kerala, India", latitude: 9.9312, longitude: 76.2673, timezone: "Asia/Kolkata" },
  { name: "Chandigarh, India", latitude: 30.7333, longitude: 76.7794, timezone: "Asia/Kolkata" },
  { name: "Bhopal, Madhya Pradesh, India", latitude: 23.2599, longitude: 77.4126, timezone: "Asia/Kolkata" },
  { name: "Indore, Madhya Pradesh, India", latitude: 22.7196, longitude: 75.8577, timezone: "Asia/Kolkata" },
  { name: "Surat, Gujarat, India", latitude: 21.1702, longitude: 72.8311, timezone: "Asia/Kolkata" },
  { name: "Nagpur, Maharashtra, India", latitude: 21.1458, longitude: 79.0882, timezone: "Asia/Kolkata" },
  { name: "Coimbatore, Tamil Nadu, India", latitude: 11.0168, longitude: 76.9558, timezone: "Asia/Kolkata" },
  { name: "Guwahati, Assam, India", latitude: 26.1445, longitude: 91.7362, timezone: "Asia/Kolkata" },
  { name: "Dubai, UAE", latitude: 25.2048, longitude: 55.2708, timezone: "Asia/Dubai" },
  { name: "Singapore", latitude: 1.3521, longitude: 103.8198, timezone: "Asia/Singapore" },
  { name: "London, UK", latitude: 51.5074, longitude: -0.1278, timezone: "Europe/London" },
  { name: "New York, USA", latitude: 40.7128, longitude: -74.0060, timezone: "America/New_York" },
  { name: "Chicago, USA", latitude: 41.8781, longitude: -87.6298, timezone: "America/Chicago" },
  { name: "San Francisco, USA", latitude: 37.7749, longitude: -122.4194, timezone: "America/Los_Angeles" },
  { name: "Toronto, Canada", latitude: 43.6532, longitude: -79.3832, timezone: "America/Toronto" },
  { name: "Sydney, Australia", latitude: -33.8688, longitude: 151.2093, timezone: "Australia/Sydney" },
];

export const COMMON_TIMEZONES = [
  { label: "IST (UTC+05:30) — India", value: "Asia/Kolkata" },
  { label: "GST (UTC+04:00) — Dubai / UAE", value: "Asia/Dubai" },
  { label: "SGT (UTC+08:00) — Singapore", value: "Asia/Singapore" },
  { label: "GMT / BST — London (UK)", value: "Europe/London" },
  { label: "EST / EDT — New York (US East)", value: "America/New_York" },
  { label: "CST / CDT — Chicago (US Central)", value: "America/Chicago" },
  { label: "PST / PDT — Los Angeles (US West)", value: "America/Los_Angeles" },
  { label: "EST / EDT — Toronto (Canada)", value: "America/Toronto" },
  { label: "AEST / AEDT — Sydney (Australia)", value: "Australia/Sydney" },
  { label: "UTC / GMT (UTC+00:00)", value: "UTC" },
];

export function matchBirthPlacePreset(query: string): BirthPlacePreset | null {
  const clean = String(query || "").trim().toLowerCase();
  if (!clean) return null;
  const exact = BIRTH_PLACE_PRESETS.find((p) => p.name.toLowerCase() === clean);
  if (exact) return exact;
  return (
    BIRTH_PLACE_PRESETS.find((p) => p.name.toLowerCase().startsWith(clean)) ||
    BIRTH_PLACE_PRESETS.find((p) => p.name.toLowerCase().includes(clean)) ||
    null
  );
}
