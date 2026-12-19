import { dedupeSuggestions, fromNominatimReverse, fromPhotonFeature, provinceName } from './osm-address.js';

// Dữ liệu lấy từ Photon / Nominatim thật (12/2026), đã rút gọn
const feature = (properties: Record<string, unknown>, coordinates: [number, number] = [108.3268, 15.8771]) => ({
  geometry: { type: 'Point', coordinates },
  properties: { countrycode: 'VN', osm_type: 'N', osm_id: 1, ...properties },
});

describe('fromPhotonFeature', () => {
  it('builds an address suggestion with the house number and street', () => {
    const suggestion = fromPhotonFeature(
      feature({
        osm_type: 'N',
        osm_id: 4887456421,
        osm_key: 'amenity',
        osm_value: 'restaurant',
        type: 'house',
        name: 'Met Hoi An',
        housenumber: '49',
        street: 'Nguyễn Thái Học',
        locality: 'Phố cổ Hội An',
        district: 'Hội An',
        city: 'Đà Nẵng',
      }),
    );
    expect(suggestion).toEqual({
      id: 'N4887456421',
      kind: 'address',
      name: 'Met Hoi An',
      context: '49 Nguyễn Thái Học, Phố cổ Hội An, Hội An, Đà Nẵng',
      position: { lat: 15.8771, lng: 108.3268 },
      bounds: null,
      addressLine: '49 Nguyễn Thái Học',
    });
  });

  it('treats a street as a street, with its bounds in west-south-east-north order', () => {
    const suggestion = fromPhotonFeature(
      feature({
        osm_type: 'W',
        osm_id: 7,
        osm_key: 'highway',
        osm_value: 'service',
        type: 'street',
        name: 'Nguyễn Thái Học',
        locality: 'Phố cổ Hội An',
        district: 'Hội An',
        city: 'Đà Nẵng',
        extent: [108.3261, 15.8775, 108.3297, 15.8763],
      }),
    );
    expect(suggestion).toMatchObject({
      id: 'W7',
      kind: 'street',
      name: 'Nguyễn Thái Học',
      context: 'Phố cổ Hội An, Hội An, Đà Nẵng',
      addressLine: 'Nguyễn Thái Học',
      bounds: [108.3261, 15.8763, 108.3297, 15.8775],
    });
  });

  it('gives no address line for an area and strips the province prefix', () => {
    const suggestion = fromPhotonFeature(
      feature({
        osm_type: 'R',
        osm_id: 9,
        osm_key: 'boundary',
        osm_value: 'administrative',
        type: 'county',
        name: 'Phường Xuân Hương - Đà Lạt',
        state: 'Tỉnh Lâm Đồng',
      }),
    );
    expect(suggestion).toMatchObject({ kind: 'area', context: 'Lâm Đồng', addressLine: null });
  });

  it('drops results outside Vietnam and results without a name', () => {
    expect(fromPhotonFeature(feature({ countrycode: 'LA', name: 'LT' }))).toBeNull();
    expect(fromPhotonFeature(feature({ osm_key: 'place', type: 'city' }))).toBeNull();
  });

  it('removes duplicates such as a street split into several OSM ways', () => {
    const a = fromPhotonFeature(feature({ osm_id: 1, type: 'street', name: 'Trần Phú', city: 'Đà Nẵng' }))!;
    const b = fromPhotonFeature(feature({ osm_id: 2, type: 'street', name: 'Trần Phú', city: 'Đà Nẵng' }))!;
    expect(dedupeSuggestions([a, b])).toEqual([a]);
  });
});

describe('fromNominatimReverse', () => {
  it('reads the ward from suburb and the province from state', () => {
    expect(
      fromNominatimReverse({
        osm_type: 'way',
        osm_id: 42,
        display_name: 'QL.20, Ấp Hồng Lạc, Phường Xuân Hương - Đà Lạt, Đà Lạt, Tỉnh Lâm Đồng, 66117, Việt Nam',
        address: {
          road: 'QL.20',
          neighbourhood: 'Ấp Hồng Lạc',
          suburb: 'Phường Xuân Hương - Đà Lạt',
          city: 'Đà Lạt',
          state: 'Tỉnh Lâm Đồng',
          'ISO3166-2-lvl4': 'VN-35',
          postcode: '66117',
          country_code: 'vn',
        },
      }),
    ).toEqual({
      osmPlaceId: 'W42',
      houseNumber: null,
      road: 'QL.20',
      ward: 'Phường Xuân Hương - Đà Lạt',
      district: null,
      province: 'Lâm Đồng',
      countryCode: 'VN',
      postalCode: '66117',
    });
  });

  it('uses the ISO code for a centrally run city that has no state (not the old city name)', () => {
    const result = fromNominatimReverse({
      osm_type: 'node',
      osm_id: 5,
      display_name: 'Handicraft Ships, 145, Trần Phú, Phường Hội An, Hội An, Thành phố Đà Nẵng, 51319, Việt Nam',
      address: {
        house_number: '145',
        road: 'Trần Phú',
        suburb: 'Phường Hội An',
        city: 'Hội An',
        'ISO3166-2-lvl4': 'VN-DN',
        postcode: '51319',
        country_code: 'vn',
      },
    });
    expect(result).toMatchObject({ houseNumber: '145', road: 'Trần Phú', ward: 'Phường Hội An', province: 'Đà Nẵng' });
  });

  it('falls back to the "Thành phố …" part of the full address, then to the city', () => {
    expect(
      fromNominatimReverse({
        display_name: 'Đường Lê Lợi, Phường Thuận Hóa, Thành phố Huế, Việt Nam',
        address: { road: 'Đường Lê Lợi', suburb: 'Phường Thuận Hóa', city: 'Huế', country_code: 'vn' },
      })?.province,
    ).toBe('Huế');
    expect(
      fromNominatimReverse({
        display_name: 'Phường Hoàn Kiếm, Hà Nội, Việt Nam',
        address: { suburb: 'Phường Hoàn Kiếm', city: 'Hà Nội', country_code: 'vn' },
      })?.province,
    ).toBe('Hà Nội');
  });

  it('returns null when there is no address at that point', () => {
    expect(fromNominatimReverse({ error: 'Unable to geocode' })).toBeNull();
  });
});

describe('provinceName', () => {
  it('strips "Tỉnh" and "Thành phố"', () => {
    expect(provinceName('Thành phố Hồ Chí Minh')).toBe('Hồ Chí Minh');
    expect(provinceName('Tỉnh Lâm Đồng')).toBe('Lâm Đồng');
    expect(provinceName('Hà Nội')).toBe('Hà Nội');
  });
});
