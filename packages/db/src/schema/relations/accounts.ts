import { relations } from 'drizzle-orm';

import {
  consoleRoleMembers,
  consoleRoles,
  organizationMembers,
  organizations,
  tokenReservations,
  tokenUsage,
  users,
} from '../accounts.js';
import { notifications, savedSearches } from '../alerts.js';
import { vendorProfiles } from '../compliance-vendors.js';

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(organizationMembers),
  consoleRoles: many(consoleRoleMembers),
  savedSearches: many(savedSearches),
  notifications: many(notifications),
}));

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  members: many(organizationMembers),
  vendorProfile: one(vendorProfiles),
  tokenUsage: many(tokenUsage),
  tokenReservations: many(tokenReservations),
  reviewedBy: one(users, { fields: [organizations.reviewedByUserId], references: [users.id] }),
}));

export const organizationMembersRelations = relations(organizationMembers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationMembers.organizationId],
    references: [organizations.id],
  }),
  user: one(users, { fields: [organizationMembers.userId], references: [users.id] }),
}));

export const tokenUsageRelations = relations(tokenUsage, ({ one }) => ({
  organization: one(organizations, {
    fields: [tokenUsage.organizationId],
    references: [organizations.id],
  }),
}));

export const tokenReservationsRelations = relations(tokenReservations, ({ one }) => ({
  organization: one(organizations, {
    fields: [tokenReservations.organizationId],
    references: [organizations.id],
  }),
}));

export const consoleRolesRelations = relations(consoleRoles, ({ many }) => ({
  members: many(consoleRoleMembers),
}));

export const consoleRoleMembersRelations = relations(consoleRoleMembers, ({ one }) => ({
  role: one(consoleRoles, { fields: [consoleRoleMembers.roleId], references: [consoleRoles.id] }),
  user: one(users, { fields: [consoleRoleMembers.userId], references: [users.id] }),
}));

export const savedSearchesRelations = relations(savedSearches, ({ one }) => ({
  user: one(users, { fields: [savedSearches.userId], references: [users.id] }),
  organization: one(organizations, {
    fields: [savedSearches.organizationId],
    references: [organizations.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));
