export interface Preset {
  id: string;
  name: string;
  defaultPrice: number;
  estimatedMinutes?: number;
  notesTemplate?: string;
  color: string;
  icon?: string;
  sortOrder: number;
}
