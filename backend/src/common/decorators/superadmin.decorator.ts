import { applyDecorators, UseGuards } from "@nestjs/common";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "src/common/guards/roles.guard";

export const SuperAdminOnly = () =>
  applyDecorators(UseGuards(RolesGuard), Roles("superadmin"));

export const AdminOrAbove = () =>
  applyDecorators(UseGuards(RolesGuard), Roles("admin", "superadmin"));

export const ModeratorOrAbove = () =>
  applyDecorators(
    UseGuards(RolesGuard),
    Roles("moderator", "admin", "superadmin"),
  );

/**
 * Everyone who uses the lead app: field agents, the lead admins who run them,
 * and super admins, who oversee everything.
 */
export const LeadTeam = () =>
  applyDecorators(
    UseGuards(RolesGuard),
    Roles("agent", "leadadmin", "superadmin"),
  );

/** Lead admins and super admins: every lead, and the agent accounts. */
export const LeadAdminOrAbove = () =>
  applyDecorators(UseGuards(RolesGuard), Roles("leadadmin", "superadmin"));
