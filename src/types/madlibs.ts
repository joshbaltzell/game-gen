export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "name"
  | "place"
  | "creature"
  | "weapon"
  | "item";

export interface ThemeBlank {
  id: string;
  label: string;
  placeholder: string;
  partOfSpeech: PartOfSpeech;
  maxLength: number;
  suggestions?: string[];
}

export interface Theme {
  id: string;
  name: string;
  description: string;
  blanks: ThemeBlank[];
  /** Used in prompts, such as "space adventure". */
  genre: string;
  /** The Mad Libs page. `{id}` marks where each blank goes. */
  page: string;
  /** Page color for this theme. Dark enough for white text. */
  color: string;
  levelCount: number;
}
