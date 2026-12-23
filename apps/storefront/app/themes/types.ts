import type { ReactNode } from "react";
import type { HomeData, HomeView, OpeningPhoto } from "@/lib/home";
import type { Store } from "@/lib/types";

export interface OpeningProps {
  title: string;
  photo: OpeningPhoto | null;
  second?: OpeningPhoto | null;
  /** Texto de apoio, abaixo do título. */
  children?: ReactNode;
  action?: ReactNode;
}

export interface HomeProps extends HomeData {
  store: Store;
  view: HomeView;
}
