import { Category } from "@/generated/prisma/client";

export type DigestItemView = {
  id: string;
  title: string;
  url: string;
  imageUrl: string | null;
  sourceName: string;
  isEditorial: boolean;
  reason: "FOLLOWED" | "EDITORIAL" | "ALGORITHMIC";
};

export type ModuleView = {
  id: string;
  category: Category;
  label: string;
  itemCap: number;
  items: DigestItemView[];
  x: number;
  y: number;
  w: number;
  h: number;
};
