import * as yup from "yup";

/**
 * The same limits the server enforces (AC32), with the same words, so most
 * mistakes are caught before saving. The server checks again and its
 * message is shown inline if it still refuses.
 */

export const ATTEMPTS_MIN = 1;
export const ATTEMPTS_MAX = 10;
export const COOLDOWN_MAX = 720;
export const REASON_MIN = 3;
export const REASON_MAX = 500;
export const NOTE_MIN = 10;
export const NOTE_MAX = 500;

/** "HH:MM" from 00:00 to 23:59, or "24:00" (midnight, as an end) */
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
export const minutesOf = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Empty input becomes undefined, so "required" gives our message rather than "must be a number" */
const wholeNumber = (label: string) =>
  yup
    .number()
    .transform((v, raw) => (raw === "" || raw === null || Number.isNaN(v) ? undefined : v))
    .typeError(`${label} must be a whole number`)
    .integer(`${label} must be a whole number`);

export const settingsSchema = yup.object({
  maxAttempts: wholeNumber("Maximum attempts")
    .required("Enter the maximum attempts")
    .min(ATTEMPTS_MIN, "Maximum attempts must be at least 1")
    .max(ATTEMPTS_MAX, "Maximum attempts can't be more than 10"),
  cooldownHours: wholeNumber("Cooldown")
    .required("Enter the cooldown in hours")
    .min(0, "Cooldown can't be negative")
    .max(COOLDOWN_MAX, "Cooldown can't be more than 720 hours"),
});
export type SettingsForm = yup.InferType<typeof settingsSchema>;

export const windowSchema = yup.object({
  days: yup.array(yup.number().integer().min(1).max(7).required()).min(1, "Pick at least one day").required("Pick at least one day"),
  start: yup
    .string()
    .required("Enter a start time")
    .matches(HHMM, "Times must be HH:MM, for example 09:00")
    .test("not-midnight-start", "The start can't be 24:00", (v) => v !== "24:00"),
  end: yup
    .string()
    .required("Enter an end time")
    .matches(HHMM, "Times must be HH:MM, for example 09:00")
    .test("after-start", "The end time must be after the start time", function (end) {
      const { start } = this.parent as { start?: string };
      if (!end || !start || !HHMM.test(end) || !HHMM.test(start)) return true;
      return minutesOf(end) > minutesOf(start);
    }),
});
export type WindowForm = yup.InferType<typeof windowSchema>;

/** A campaign's own attempts limit: blank = use the global value */
export const campaignAttemptsSchema = yup.object({
  maxAttempts: wholeNumber("Maximum attempts")
    .nullable()
    .min(ATTEMPTS_MIN, "Maximum attempts must be at least 1")
    .max(ATTEMPTS_MAX, "Maximum attempts can't be more than 10"),
});

export const addDncSchema = yup.object({
  by: yup.mixed<"person" | "phone">().oneOf(["person", "phone"]).required(),
  userId: yup.string().when("by", {
    is: "person",
    then: (s) => s.required("Choose a person from the list"),
    otherwise: (s) => s.strip(),
  }),
  phone: yup.string().when("by", {
    is: "phone",
    then: (s) =>
      s
        .trim()
        .required("Type the phone number")
        .test("digits", "That isn't a phone number we can read. Include the country code, for example +234 803 123 4567.", (v) => {
          const digits = (v ?? "").replace(/\D/g, "");
          return digits.length >= 7 && digits.length <= 15 && /^[+\d\s().-]+$/.test(v ?? "");
        }),
    otherwise: (s) => s.strip(),
  }),
  kind: yup.mixed<"opt_out" | "block">().oneOf(["opt_out", "block"], "Choose opt-out or block.").required("Choose opt-out or block."),
  reason: yup
    .string()
    .trim()
    .required("Give a reason of 3 to 500 characters.")
    .min(REASON_MIN, "Give a reason of 3 to 500 characters.")
    .max(REASON_MAX, "Give a reason of 3 to 500 characters."),
});
export type AddDncForm = yup.InferType<typeof addDncSchema>;

export const removeDncSchema = yup.object({
  mustConfirm: yup.boolean().required(),
  note: yup
    .string()
    .trim()
    .required("Add a note of 10 to 500 characters.")
    .min(NOTE_MIN, "Add a note of 10 to 500 characters.")
    .max(NOTE_MAX, "Add a note of 10 to 500 characters."),
  confirmPersonAsked: yup
    .boolean()
    .required()
    .when("mustConfirm", {
      is: true,
      then: (s) => s.oneOf([true], "Confirm that the person asked to be contacted again."),
    }),
});
export type RemoveDncForm = yup.InferType<typeof removeDncSchema>;

export const phoneSearchSchema = yup.object({
  phone: yup
    .string()
    .trim()
    .required("Type the full phone number")
    .test("digits", "Type the full number, with the country code if it isn't Nigerian", (v) => (v ?? "").replace(/\D/g, "").length >= 7),
});
export type PhoneSearchForm = yup.InferType<typeof phoneSearchSchema>;
