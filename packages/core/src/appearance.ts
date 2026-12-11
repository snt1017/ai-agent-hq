export interface Appearance {
  brand: string;
  subtitle: string;
  officeTitle: string;
  sign: string;
  accent: string;
  background: string;
  wall: string;
  logo: string;
  desks: number;
}
export const defaultAppearance: Appearance = {
  brand: "Headquarters",
  subtitle: "AGENT OPERATIONS",
  officeTitle: "The office",
  sign: "AI HQ",
  accent: "#315b45",
  background: "#f8f5ec",
  wall: "#60857d",
  logo: "",
  desks: 4,
};
export const maxDesks = 20;
