export const getGenderLabel = (
  gender: string | null | undefined,
  translate: (key: string) => string,
  fallback = "",
): string => {
  switch (gender?.trim().toLowerCase()) {
    case "male":
    case "nam":
      return translate("PROFILE.GENDER_MALE");
    case "female":
    case "nữ":
      return translate("PROFILE.GENDER_FEMALE");
    case "other":
    case "khác":
      return translate("PROFILE.GENDER_OTHER");
    default:
      return fallback;
  }
};
