const ALLOWED_SORTS = new Set(['recommended', 'rating', 'price_low', 'price_high', 'newest', 'popular']);

function readNumber(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined) return { value: undefined };
  if (typeof value !== 'string' || value.trim() === '') return { error: `${field} must be a number` };
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    return { error: `${field} must be between ${min} and ${max}` };
  }
  return { value: number };
}

function validateArtistQuery(req, res, next) {
  const query = req.query;
  const textFields = ['q', 'city', 'postalCode', 'category'];
  for (const field of textFields) {
    if (query[field] !== undefined && (typeof query[field] !== 'string' || query[field].trim().length > 120)) {
      return res.status(400).json({ success: false, message: `${field} must be a string of 120 characters or fewer` });
    }
  }

  const minPrice = readNumber(query.minPrice, 'minPrice');
  const maxPrice = readNumber(query.maxPrice, 'maxPrice');
  const minRating = readNumber(query.minRating, 'minRating', { min: 0, max: 5 });
  for (const parsed of [minPrice, maxPrice, minRating]) {
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
  }
  if (minPrice.value !== undefined && maxPrice.value !== undefined && minPrice.value > maxPrice.value) {
    return res.status(400).json({ success: false, message: 'minPrice cannot be greater than maxPrice' });
  }

  const sort = query.sort || 'newest';
  if (typeof sort !== 'string' || !ALLOWED_SORTS.has(sort)) {
    return res.status(400).json({ success: false, message: 'sort must be recommended, rating, price_low, price_high, newest, or popular' });
  }

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || page > 100000) {
    return res.status(400).json({ success: false, message: 'page must be an integer between 1 and 100000' });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ success: false, message: 'limit must be an integer between 1 and 100' });
  }

  req.marketplaceFilters = {
    q: query.q?.trim() || '',
    city: query.city?.trim() || '',
    postalCode: query.postalCode?.trim() || '',
    category: query.category?.trim() || '',
    minPrice: minPrice.value,
    maxPrice: maxPrice.value,
    minRating: minRating.value,
    sort,
    page,
    limit
  };
  return next();
}

function validateArtistId(req, res, next) {
  const artistId = req.params.artistId;
  if (!artistId || artistId.length > 128) {
    return res.status(400).json({ success: false, message: 'artistId is invalid' });
  }
  return next();
}

module.exports = { validateArtistQuery, validateArtistId };
