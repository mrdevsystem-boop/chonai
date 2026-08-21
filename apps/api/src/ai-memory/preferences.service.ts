import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { UserPreference } from "../database/entities/user-preference.entity";
import { CacheService } from "../common/cache.service";
import { PatchPreferencesDto } from "./dto/patch-preferences.dto";

/**
 * CHONAI_API_DB_CONTRACT.md §4 — `user_preferences`, owner-only,
 * `GET/PATCH /ai-memory/preferences`. Reuses the shared `CacheService`/
 * `cacheTtlSeconds` convention (Slice 08 Owner Decision 7/8-precedent from
 * Slice 07) — no second TTL tier introduced. Row is lazily created on
 * first read, same pattern as Deal Radar's `getSubscription` (Slice 06).
 */
@Injectable()
export class PreferencesService {
  constructor(
    @InjectRepository(UserPreference) private readonly prefs: Repository<UserPreference>,
    private readonly cache: CacheService
  ) {}

  private key(userId: string): string {
    return `ai-memory:preferences:${userId}`;
  }

  async get(userId: string): Promise<UserPreference> {
    return this.cache.getOrSet(this.key(userId), async () => {
      let pref = await this.prefs.findOne({ where: { userId } });
      if (!pref) {
        pref = await this.prefs.save(this.prefs.create({ userId, interests: [], preferredChannels: [] }));
      }
      return pref;
    });
  }

  async update(userId: string, dto: PatchPreferencesDto): Promise<UserPreference> {
    let pref = await this.prefs.findOne({ where: { userId } });
    if (!pref) {
      pref = this.prefs.create({ userId, interests: [], preferredChannels: [] });
    }
    if (dto.interests !== undefined) pref.interests = dto.interests;
    if (dto.budgetRange !== undefined) pref.budgetRange = dto.budgetRange;
    if (dto.preferredChannels !== undefined) pref.preferredChannels = dto.preferredChannels;
    const saved = await this.prefs.save(pref);
    await this.cache.invalidate(this.key(userId));
    return saved;
  }
}
