import Constants from "expo-constants";

const appVariant = Constants.expoConfig?.extra?.appVariant;

export const GX_BRAND = process.env.EXPO_PUBLIC_GX_BRAND === "1";
export const MOBILE_BRAND_TITLE = GX_BRAND ? "GX" : "T3 Code";
export const T3_CODE_BRAND_MARK_SOURCE = GX_BRAND
  ? require("../../assets/gx/gx.png")
  : appVariant === "development"
    ? require("../../../../assets/dev/blueprint-web-apple-touch-180.png")
    : appVariant === "preview"
      ? require("../../../../assets/nightly/nightly-web-apple-touch-180.png")
      : require("../../../../assets/prod/t3-black-web-apple-touch-180.png");
