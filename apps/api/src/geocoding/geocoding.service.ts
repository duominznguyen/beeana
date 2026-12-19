import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ErrorCode,
  type GeocodingSuggestion,
  type ReverseGeocodingResult,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Env } from '../config/env.js';
import {
  dedupeSuggestions,
  fromNominatimReverse,
  fromPhotonFeature,
  type NominatimReverse,
  type PhotonFeature,
} from './osm-address.js';
import { RateGate, RateGateBusyError } from './rate-gate.js';
import { TtlCache } from './ttl-cache.js';

/** Khung bao Việt Nam đất liền và đảo ven bờ: [tây, nam, đông, bắc] */
const VIETNAM_BBOX = '102.1,8.1,109.6,23.4';
const SUGGESTION_LIMIT = 6;
const REQUEST_TIMEOUT_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly photonUrl: string;
  private readonly nominatimUrl: string;
  private readonly userAgent: string;
  private readonly searchCache = new TtlCache<GeocodingSuggestion[]>(DAY_MS, 2000);
  private readonly reverseCache = new TtlCache<ReverseGeocodingResult | null>(7 * DAY_MS, 5000);
  /** Chính sách Nominatim: tối đa 1 request/giây cho cả ứng dụng */
  private readonly nominatimGate = new RateGate(1100, 4000);
  /** Photon không công bố giới hạn cứng, vẫn giữ nhịp vừa phải */
  private readonly photonGate = new RateGate(200, 3000);

  constructor(config: ConfigService<Env, true>) {
    this.photonUrl = config.get('GEOCODING_PHOTON_URL', { infer: true }).replace(/\/$/, '');
    this.nominatimUrl = config.get('GEOCODING_NOMINATIM_URL', { infer: true }).replace(/\/$/, '');
    this.userAgent =
      config.get('GEOCODING_USER_AGENT', { infer: true }) ??
      `Beeana (+${config.get('WEB_ORIGIN', { infer: true })})`;
  }

  /** Gợi ý địa chỉ ở Việt Nam khi host gõ (Photon) */
  async search(query: string): Promise<GeocodingSuggestion[]> {
    const key = query.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    const cached = this.searchCache.get(key);
    if (cached) {
      return cached;
    }
    const url = new URL(`${this.photonUrl}/api/`);
    url.searchParams.set('q', query.normalize('NFC'));
    url.searchParams.set('bbox', VIETNAM_BBOX);
    // Lấy dư vì một số kết quả bị lọc (ngoài Việt Nam, trùng)
    url.searchParams.set('limit', String(SUGGESTION_LIMIT * 2));
    const body = await this.throttled(this.photonGate, () =>
      this.fetchJson<{ features?: PhotonFeature[] }>(url, 'photon'),
    );
    const suggestions = dedupeSuggestions(
      (body.features ?? []).flatMap((feature) => fromPhotonFeature(feature) ?? []),
    ).slice(0, SUGGESTION_LIMIT);
    this.searchCache.set(key, suggestions);
    return suggestions;
  }

  /** Địa chỉ tại một tọa độ (Nominatim). null khi chỗ đó không có địa chỉ */
  async reverse(lat: number, lng: number): Promise<ReverseGeocodingResult | null> {
    // Làm tròn ~1 m: thả ghim gần như cùng chỗ thì dùng lại kết quả
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cached = this.reverseCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const url = new URL(`${this.nominatimUrl}/reverse`);
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lng.toFixed(6));
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('zoom', '18');
    url.searchParams.set('accept-language', 'vi');
    const body = await this.throttled(this.nominatimGate, () =>
      this.fetchJson<NominatimReverse>(url, 'nominatim'),
    );
    const result = fromNominatimReverse(body);
    this.reverseCache.set(key, result);
    return result;
  }

  /** Chờ tới lượt; hàng chờ quá dài (nhiều host cùng lúc) thì báo bận thay vì treo request */
  private async throttled<T>(gate: RateGate, task: () => Promise<T>): Promise<T> {
    try {
      return await gate.run(task);
    } catch (error) {
      if (error instanceof RateGateBusyError) {
        throw this.unavailable();
      }
      throw error;
    }
  }

  private async fetchJson<T>(url: URL, service: string): Promise<T> {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } catch (error) {
      this.logger.warn(`${service} request failed: ${(error as Error).message}`);
      throw this.unavailable();
    }
  }

  private unavailable() {
    return new AppException(
      ErrorCode.SERVICE_UNAVAILABLE,
      'Address lookup is unavailable right now',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}
