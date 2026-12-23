import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import reportClassic from "./postcss-report-classic.js";

export default {
  plugins: [tailwindcss, autoprefixer, reportClassic()],
};
