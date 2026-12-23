import { StoreTheme } from "@open-commerce/shared";
import type { ComponentType } from "react";
import { LabelHome } from "./label/home";
import { LabelOpening } from "./label/opening";
import { ShowcaseHome } from "./showcase/home";
import { ShowcaseOpening } from "./showcase/opening";
import type { HomeProps, OpeningProps } from "./types";
import { WorkbenchHome } from "./workbench/home";
import { WorkbenchOpening } from "./workbench/opening";

export const HOMES: Record<StoreTheme, ComponentType<HomeProps>> = {
  [StoreTheme.SHOWCASE]: ShowcaseHome,
  [StoreTheme.WORKBENCH]: WorkbenchHome,
  [StoreTheme.LABEL]: LabelHome,
};

export const OPENINGS: Record<StoreTheme, ComponentType<OpeningProps>> = {
  [StoreTheme.SHOWCASE]: ShowcaseOpening,
  [StoreTheme.WORKBENCH]: WorkbenchOpening,
  [StoreTheme.LABEL]: LabelOpening,
};
