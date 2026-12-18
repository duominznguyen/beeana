import type { PropertyType } from "@beeana/shared";
import {
  Building2Icon,
  BuildingIcon,
  CaravanIcon,
  CastleIcon,
  HotelIcon,
  HouseIcon,
  HousePlusIcon,
  SparklesIcon,
  TentTreeIcon,
  TractorIcon,
  TreePineIcon,
  type LucideIcon,
} from "lucide-react";

export const PROPERTY_TYPE_ICONS: Record<PropertyType, LucideIcon> = {
  HOUSE: HouseIcon,
  APARTMENT: Building2Icon,
  VILLA: CastleIcon,
  TOWNHOUSE: BuildingIcon,
  HOMESTAY: HousePlusIcon,
  GUESTHOUSE: HotelIcon,
  BUNGALOW: TentTreeIcon,
  CABIN: TreePineIcon,
  TINY_HOME: CaravanIcon,
  FARM_STAY: TractorIcon,
  OTHER: SparklesIcon,
};
