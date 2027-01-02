/**
 * The fixed lists behind country, business type and reply labels. Countries
 * and types match the backend's (TradelyBackend src/utils/prospectFields.ts):
 * change both together.
 */

// The 249 codes of ISO 3166-1
export const COUNTRY_CODES: readonly string[] =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " "
  );

const names = new Intl.DisplayNames(["en"], { type: "region" });
/** "DE" → "Germany" */
export const countryName = (code: string) => names.of(code) ?? code;

export const COUNTRIES = COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, "en"));

export const BUSINESS_TYPES = {
  importer: "Importer",
  wholesaler: "Wholesaler",
  distributor: "Distributor",
  processor: "Processor",
  manufacturer: "Manufacturer",
  retailer: "Retailer",
  exporter: "Exporter",
  other: "Other",
} as const;
export type BusinessType = keyof typeof BUSINESS_TYPES;

/** The list filters' value for "nothing set" */
export const NOT_SET = "none";

/** What the server said went wrong, or our own words when it said nothing */
export const errorText = (err: unknown, fallback: string) => (err as { data?: { error?: string } } | undefined)?.data?.error || fallback;

export const REPLY_KIND: Record<string, string> = { genuine: "They replied by email", out_of_office: "Out of office", bounce: "Could not be delivered" };

export const UNMATCHED_REASON: Record<string, string> = {
  no_prospect: "No prospect has this email address",
  several_prospects: "More than one prospect fits",
  prospect_gone: "The prospect it answers was deleted",
  unknown_address: "Sent to an address we don't recognise",
  sender_unreadable: "We couldn't tell who sent it",
  sent_back: "Sent back from a prospect",
};
