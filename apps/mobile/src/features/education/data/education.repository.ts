import * as Crypto from 'expo-crypto';
import { and, eq } from 'drizzle-orm';
import { db, educationProgress } from '@/core/db';
import {
  buildEducationSummary,
  EDUCATION_TIPS,
  isValidEducationTipId,
} from '../domain/tipsCatalog';
import { markTipSchema, type EducationCatalogSummary } from '../domain/types';

export const educationRepository = {
  /**
   * Obtiene el catálogo educativo junto con el estado de lectura del usuario (RF-016).
   */
  getSummary(userId: string): EducationCatalogSummary {
    const rows = db
      .select({
        tipId: educationProgress.tipId,
        readAt: educationProgress.readAt,
      })
      .from(educationProgress)
      .where(eq(educationProgress.userId, userId))
      .all();

    const readMap = new Map<string, string>();
    for (const row of rows) {
      readMap.set(row.tipId, row.readAt);
    }

    return buildEducationSummary(readMap, EDUCATION_TIPS);
  },

  /**
   * Marca una cápsula educativa como leída de forma idempotente en SQLite.
   */
  markAsRead(userId: string, tipId: string): void {
    const valid = markTipSchema.parse({ tipId });
    if (!isValidEducationTipId(valid.tipId)) {
      throw new Error(`Cápsula educativa inexistente: ${valid.tipId}`);
    }

    const existing = db
      .select({ id: educationProgress.id })
      .from(educationProgress)
      .where(
        and(
          eq(educationProgress.userId, userId),
          eq(educationProgress.tipId, valid.tipId)
        )
      )
      .get();

    if (existing) return;

    const now = new Date().toISOString();
    db.insert(educationProgress)
      .values({
        id: Crypto.randomUUID(),
        userId,
        tipId: valid.tipId,
        readAt: now,
        createdAt: now,
      })
      .run();
  },

  /**
   * Permite desmarcar una cápsula si el usuario desea releerla como pendiente.
   */
  markAsUnread(userId: string, tipId: string): void {
    const valid = markTipSchema.parse({ tipId });
    db.delete(educationProgress)
      .where(
        and(
          eq(educationProgress.userId, userId),
          eq(educationProgress.tipId, valid.tipId)
        )
      )
      .run();
  },
};
