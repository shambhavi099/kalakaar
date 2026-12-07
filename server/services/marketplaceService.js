const { db } = require('../config/firebase');

const ACTIVE_VALUES = new Set(['active', 'approved', 'published', 'public']);
const INACTIVE_VALUES = new Set(['inactive', 'pending', 'rejected', 'suspended', 'disabled', 'draft', 'deleted', 'hidden']);

function isActiveRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.isDeleted === true || record.deleted === true || record.isActive === false || record.active === false || record.isApproved === false || record.approved === false) return false;
  for (const key of ['status', 'sellerStatus', 'applicationStatus', 'moderationStatus']) {
    const value = record[key];
    if (typeof value === 'string') {
      const normalized = value.toLowerCase();
      if (INACTIVE_VALUES.has(normalized)) return false;
      if (['sellerStatus', 'applicationStatus', 'moderationStatus'].includes(key) && !ACTIVE_VALUES.has(normalized)) return false;
    }
  }
  return true;
}

function stringValue(value) {
  return typeof value === 'string' ? value : '';
}

function getCity(profile) {
  if (typeof profile.city === 'string') return profile.city.trim();
  if (typeof profile.location === 'string') return profile.location.split(',')[0].trim();
  if (profile.location && typeof profile.location.city === 'string') return profile.location.city.trim();
  return '';
}

function getPostalCode(profile) {
  const value = profile.postalCode ?? profile.pinCode ?? profile.location?.postalCode ?? profile.location?.pinCode;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function getCategories(profile) {
  const value = profile.categories || profile.serviceCategories || profile.categoryIds || profile.category || [];
  const entries = Array.isArray(value) ? value : [value];
  return entries.map((entry) => {
    if (typeof entry === 'string') return { id: entry, name: entry };
    if (!entry || typeof entry !== 'object') return null;
    const id = entry.id || entry.categoryId || entry.slug || '';
    const name = entry.name || entry.title || entry.label || '';
    return id || name ? { id: String(id || name), name: String(name || id) } : null;
  }).filter(Boolean);
}

function serviceIsActive(service) {
  if (!service || typeof service !== 'object') return false;
  if (service.isDeleted === true || service.deleted === true || service.isActive === false || service.active === false) return false;
  if (typeof service.status === 'string') return service.status.toLowerCase() === 'active';
  return service.isActive === true || service.active === true;
}

function getEmbeddedServices(profile) {
  const services = Array.isArray(profile.services) ? profile.services : [];
  return services.filter((service) => service && typeof service === 'object' && serviceIsActive(service));
}

function getStartingPrice(profile, services = getEmbeddedServices(profile)) {
  const stored = Number(profile.startingPrice ?? profile.priceFrom ?? profile.minPrice);
  if (Number.isFinite(stored) && stored >= 0) return stored;
  const prices = services.map((service) => Number(service.price)).filter((price) => Number.isFinite(price) && price >= 0);
  return prices.length ? Math.min(...prices) : null;
}

function getRating(profile) {
  const rating = Number(profile.averageRating ?? profile.ratingAverage ?? profile.rating);
  return Number.isFinite(rating) ? rating : 0;
}

function getReviewCount(profile) {
  const count = Number(profile.reviewCount ?? profile.reviewsCount ?? profile.totalReviews);
  return Number.isFinite(count) && count >= 0 ? count : 0;
}

function getSearchableText(profile) {
  const categories = getCategories(profile).flatMap((category) => [category.name, category.id]);
  const services = getEmbeddedServices(profile).flatMap((service) => [service.name, service.description, service.keywords]);
  const keywords = Array.isArray(profile.keywords) ? profile.keywords : [];
  return [profile.name, profile.businessName, profile.businessTitle, profile.speciality, profile.specialty, profile.bio, profile.description, ...keywords, ...categories, ...services]
    .flat(Infinity).filter((value) => typeof value === 'string').join(' ').toLocaleLowerCase();
}

function getPortfolioPreview(profile) {
  const source = profile.portfolioPreview || profile.portfolio || profile.portfolioImages || profile.gallery || [];
  if (!Array.isArray(source)) return [];
  return source.slice(0, 6).map((item) => {
    if (typeof item === 'string') return { image: item, caption: '' };
    if (!item || typeof item !== 'object') return null;
    return { image: item.image || item.imageUrl || item.url || '', caption: stringValue(item.caption || item.title) };
  }).filter((item) => item && item.image);
}

function toMillis(value) {
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value === 'string' || value instanceof Date) {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function publicLocation(profile) {
  const source = profile.location;
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    const location = {};
    for (const key of ['city', 'state', 'country', 'postalCode', 'pinCode']) {
      if (source[key] !== undefined) location[key] = source[key];
    }
    return location;
  }
  return getCity(profile) || null;
}

function serializeArtistCard(id, profile) {
  const services = getEmbeddedServices(profile);
  return {
    artistId: id,
    name: stringValue(profile.name),
    businessName: stringValue(profile.businessName || profile.businessTitle),
    speciality: stringValue(profile.speciality || profile.specialty),
    bio: stringValue(profile.bio || profile.description),
    profileImage: stringValue(profile.profileImage || profile.avatar || profile.photoURL),
    coverImage: stringValue(profile.coverImage || profile.cover || profile.bannerImage),
    city: getCity(profile),
    postalCode: getPostalCode(profile),
    location: publicLocation(profile),
    categories: getCategories(profile),
    portfolioPreview: getPortfolioPreview(profile),
    startingPrice: getStartingPrice(profile, services),
    averageRating: getRating(profile),
    reviewCount: getReviewCount(profile)
  };
}

function categoryIsActive(category) {
  if (category.isDeleted === true || category.deleted === true || category.isActive === false || category.active === false) return false;
  if (typeof category.status === 'string') return category.status.toLowerCase() === 'active';
  if (typeof category.isActive === 'boolean') return category.isActive;
  if (typeof category.active === 'boolean') return category.active;
  return false;
}

function serializeCategory(id, category) {
  const fields = ['name', 'title', 'description', 'image', 'imageUrl', 'icon', 'color', 'slug', 'sortOrder', 'displayOrder'];
  const data = { id };
  for (const field of fields) {
    if (category[field] !== undefined) data[field] = category[field];
  }
  if (!data.name) data.name = stringValue(category.title);
  return data;
}

async function listCategories() {
  const snapshot = await db.collection('categories').get();
  return snapshot.docs
    .map((doc) => ({ id: doc.id, data: doc.data() }))
    .filter(({ data }) => categoryIsActive(data))
    .map(({ id, data }) => serializeCategory(id, data))
    .sort((a, b) => {
      const orderA = Number(a.sortOrder ?? a.displayOrder ?? 0);
      const orderB = Number(b.sortOrder ?? b.displayOrder ?? 0);
      return orderA - orderB || stringValue(a.name).localeCompare(stringValue(b.name)) || a.id.localeCompare(b.id);
    });
}

async function getPublicArtistCandidates() {
  // Firestore has no built-in full-text search or general OR across profile fields.
  // Read approved seller profiles once, then apply the combined filters in one pass.
  const snapshot = await db.collection('users')
    .where('role', '==', 'seller')
    .where('status', '==', 'active')
    .get();
  return snapshot.docs
    .filter((doc) => isActiveRecord(doc.data()))
    .map((doc) => ({ id: doc.id, profile: doc.data() }));
}

function matchesArtistFilters(profile, filters) {
  const { q, city, postalCode, category, minPrice, maxPrice, minRating } = filters;
  if (q && !getSearchableText(profile).includes(q.toLocaleLowerCase())) return false;
  if (city && getCity(profile).toLocaleLowerCase() !== city.toLocaleLowerCase()) return false;
  if (postalCode && getPostalCode(profile).replace(/\s/g, '') !== postalCode.replace(/\s/g, '')) return false;
  if (category) {
    const normalized = category.toLocaleLowerCase();
    const categories = getCategories(profile);
    if (!categories.some((item) => item.id.toLocaleLowerCase() === normalized || item.name.toLocaleLowerCase() === normalized)) return false;
  }
  const price = getStartingPrice(profile);
  if (minPrice !== undefined && (price === null || price < minPrice)) return false;
  if (maxPrice !== undefined && (price === null || price > maxPrice)) return false;
  if (minRating !== undefined && getRating(profile) < minRating) return false;
  return true;
}

function sortArtists(artists, sort) {
  const artistsWithReviews = artists.filter((artist) => artist.reviewCount > 0);
  const priorRating = artistsWithReviews.length
    ? artistsWithReviews.reduce((total, artist) => total + artist.averageRating, 0) / artistsWithReviews.length
    : null;
  const getRecommendationScore = (artist) => {
    if (priorRating === null) return artist.averageRating;
    const reviewCount = artist.reviewCount;
    return (reviewCount * artist.averageRating + 5 * priorRating) / (reviewCount + 5);
  };
  const comparators = {
    rating: (a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount,
    price_low: (a, b) => (a.startingPrice ?? Number.MAX_SAFE_INTEGER) - (b.startingPrice ?? Number.MAX_SAFE_INTEGER),
    price_high: (a, b) => (b.startingPrice ?? -1) - (a.startingPrice ?? -1),
    newest: (a, b) => b.createdAtMillis - a.createdAtMillis,
    popular: (a, b) => b.popularity - a.popularity || b.reviewCount - a.reviewCount
  };
  const compare = sort === 'recommended'
    ? (a, b) => getRecommendationScore(b) - getRecommendationScore(a) || b.reviewCount - a.reviewCount
    : comparators[sort] || comparators.newest;
  return artists.sort((a, b) => compare(a, b) || a.artistId.localeCompare(b.artistId));
}

async function listArtists(filters) {
  const candidates = await getPublicArtistCandidates();
  const matched = candidates.filter(({ profile }) => matchesArtistFilters(profile, filters));
  const cards = matched.map(({ id, profile }) => {
    const card = serializeArtistCard(id, profile);
    return {
      ...card,
      createdAtMillis: toMillis(profile.createdAt || profile.updatedAt),
      popularity: Number(profile.popularityScore || profile.bookingCount || profile.reviewCount || profile.reviewsCount || 0)
    };
  });
  sortArtists(cards, filters.sort);
  const offset = (filters.page - 1) * filters.limit;
  return {
    artists: cards.slice(offset, offset + filters.limit).map(({ createdAtMillis, popularity, ...card }) => card),
    total: cards.length
  };
}

function isPublicReview(review) {
  if (!review || typeof review !== 'object') return false;
  if (review.isDeleted === true || review.deleted === true || review.isPublic === false) return false;
  if (review.moderationStatus && review.moderationStatus !== 'approved') return false;
  if (review.status && !['active', 'approved', 'published', 'public'].includes(String(review.status).toLowerCase())) return false;
  return review.isPublic === true || ['active', 'approved', 'published', 'public'].includes(String(review.status || review.moderationStatus || '').toLowerCase());
}

function serializeAvailabilitySlot(slot, index) {
  if (typeof slot === 'string') return slot;
  if (!slot || typeof slot !== 'object') return null;
  const result = { id: String(slot.id || index) };
  for (const field of ['time', 'startTime', 'endTime', 'available', 'isAvailable', 'status']) {
    if (slot[field] !== undefined) result[field] = slot[field];
  }
  return result;
}

function serializeAvailability(item, index) {
  return {
    id: String(item.id || index),
    date: item.date || null,
    day: stringValue(item.day),
    startTime: stringValue(item.startTime),
    endTime: stringValue(item.endTime),
    slots: Array.isArray(item.slots) ? item.slots.map(serializeAvailabilitySlot).filter((slot) => slot !== null) : [],
    timezone: stringValue(item.timezone)
  };
}

function serializeReview(id, review) {
  const createdAt = review.createdAt && typeof review.createdAt.toDate === 'function'
    ? review.createdAt.toDate().toISOString()
    : review.createdAt || null;
  return {
    id,
    reviewerName: stringValue(review.reviewerName || review.displayName || review.authorName),
    rating: Number(review.rating) || 0,
    comment: stringValue(review.comment || review.text),
    createdAt
  };
}

function serializeService(id, service) {
  return {
    id,
    name: stringValue(service.name || service.title),
    description: stringValue(service.description),
    price: Number(service.price) || 0,
    duration: service.duration || service.durationMinutes || null,
    currency: service.currency || 'INR'
  };
}

function serializePortfolioItem(id, item) {
  if (typeof item === 'string') return { id, image: item, caption: '' };
  if (!item || typeof item !== 'object') return { id, image: '', caption: '' };
  const portfolioItem = {
    id,
    image: stringValue(item.image || item.imageUrl || item.url),
    caption: stringValue(item.caption || item.title)
  };
  if (Number.isFinite(Number(item.price)) && Number(item.price) > 0) portfolioItem.price = Number(item.price);
  return portfolioItem;
}

async function getSubcollectionItems(userRef, name) {
  const snapshot = await userRef.collection(name).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function getArtistDetails(artistId) {
  const ref = db.collection('users').doc(artistId);
  const snapshot = await ref.get();
  if (!snapshot.exists) return null;
  const profile = snapshot.data();
  if (profile.role !== 'seller' || profile.status !== 'active' || !isActiveRecord(profile)) return null;

  const hasEmbeddedServices = Array.isArray(profile.services);
  const hasEmbeddedReviews = Array.isArray(profile.publicReviews) || Array.isArray(profile.reviews);
  const hasEmbeddedAvailability = Array.isArray(profile.availability);
  const [serviceDocs, portfolioDocs, reviewDocs, availabilityDocs] = await Promise.all([
    hasEmbeddedServices ? Promise.resolve([]) : getSubcollectionItems(ref, 'services'),
    getSubcollectionItems(ref, 'portfolio'),
    hasEmbeddedReviews ? Promise.resolve([]) : getSubcollectionItems(ref, 'reviews'),
    hasEmbeddedAvailability ? Promise.resolve([]) : getSubcollectionItems(ref, 'availability')
  ]);

  const embeddedServices = getEmbeddedServices(profile);
  const services = (serviceDocs.length ? serviceDocs.filter(serviceIsActive) : embeddedServices)
    .map((service, index) => serializeService(service.id || service.serviceId || service.name || String(index), service));
  const embeddedPortfolio = Array.isArray(profile.portfolio) ? profile.portfolio : (profile.portfolioImages || profile.gallery || []);
  const portfolio = (portfolioDocs.length ? portfolioDocs.filter((item) => isActiveRecord(item)) : embeddedPortfolio)
    .map((item, index) => serializePortfolioItem(item.id || String(index), item));
  const embeddedReviews = Array.isArray(profile.publicReviews) ? profile.publicReviews : (Array.isArray(profile.reviews) ? profile.reviews : []);
  const reviews = (reviewDocs.length ? reviewDocs.filter(isPublicReview) : embeddedReviews.filter(isPublicReview))
    .map((review, index) => serializeReview(review.id || String(index), review))
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
    .slice(0, 20);
  const availabilitySource = availabilityDocs.length
    ? availabilityDocs.filter((item) => isActiveRecord(item))
    : (Array.isArray(profile.availability) ? profile.availability : []);
  const card = serializeArtistCard(artistId, profile);

  return {
    ...card,
    businessInfo: {
      businessName: card.businessName,
      speciality: card.speciality,
      bio: card.bio
    },
    coverImage: card.coverImage,
    services,
    portfolio: portfolio.map((item, index) => serializePortfolioItem(item.id || String(index), item)),
    averageRating: getRating(profile),
    reviewCount: getReviewCount(profile) || reviews.length,
    reviews,
    availability: availabilitySource.filter((item) => item && typeof item === 'object').map(serializeAvailability)
  };
}

module.exports = { listCategories, listArtists, getArtistDetails };
