import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import useAuth from '../../context/useAuth';
import { getArtist } from '../../api/marketplace';
import { createBooking } from '../../api/customer';

function getTodayDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getSlotText(slot) {
  if (typeof slot === 'string') return slot;
  return slot?.time || `${slot?.startTime || ''} - ${slot?.endTime || ''}`.trim();
}

function slotIsAvailable(slot) {
  return typeof slot === 'string' || (slot && slot.available !== false && slot.isAvailable !== false
    && slot.booked !== true && !['booked', 'unavailable', 'reserved', 'disabled'].includes(String(slot.status || '').toLowerCase()));
}

function getAvailableSlots(availability, date) {
  const weekday = date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toLowerCase() : '';
  return (availability || []).flatMap(item => {
    if (item.date && String(item.date).slice(0, 10) !== date) return [];
    if (!item.date && item.day && item.day.toLowerCase() !== weekday) return [];
    const slots = item.slots?.length ? item.slots : [item];
    return slots.filter(slotIsAvailable).map(getSlotText).filter(Boolean);
  });
}

function formatPrice(price) {
  return `₹${Number(price || 0).toLocaleString('en-IN')}`;
}

export default function BookingPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const [artist, setArtist] = useState(null);
  const [date, setDate] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [serviceId, setServiceId] = useState(searchParams.get('serviceId') || '');
  const [submitted, setSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getArtist(id)
      .then(result => {
        if (!active) return;
        setArtist(result);
        setServiceId(current => result.services?.some(service => service.id === current)
          ? current
          : result.services?.[0]?.id || '');
      })
      .catch(loadError => { if (active) setError(loadError.message || 'Unable to load artist details.'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [id]);

  const availableSlots = useMemo(() => getAvailableSlots(artist?.availability, date), [artist, date]);
  const selectedService = artist?.services?.find(service => service.id === serviceId);

  if (isLoading) {
    return <main className="flex min-h-screen items-center justify-center bg-[#F7F3ED] text-sm text-gray-500">Loading booking details...</main>;
  }
  if (error || !artist) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F3ED] px-6 text-center">
        <h1 className="font-serif text-3xl">{error ? 'Unable to load booking' : 'Artist not found'}</h1>
        <p role={error ? 'alert' : undefined} className="mt-3 text-sm text-gray-500">{error}</p>
        <Link to="/explore" className="mt-6 text-sm font-medium text-[#A46A4E] hover:underline">Browse artists</Link>
      </main>
    );
  }
  if (submitted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F3ED] px-6 text-center text-[#292621]">
        <h1 role="status" className="font-serif text-3xl">Your booking request was sent</h1>
      </main>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const formData = new FormData(event.currentTarget);
      await createBooking({
        artistId: artist.id,
        serviceId,
        contactName: String(formData.get('name')).trim(),
        contactPhone: String(formData.get('phone')).trim(),
        location: {
          address: String(formData.get('address')).trim(),
          city: String(formData.get('city')).trim(),
          postalCode: String(formData.get('postalCode')).trim()
        },
        date,
        timeSlot,
        notes: String(formData.get('notes')).trim()
      }, user.email);
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit your booking request.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F3ED] px-6 py-6 text-[#292621] md:px-16">
      <header className="mx-auto flex max-w-6xl items-center justify-between">
        <Link to="/" className="font-serif text-3xl font-bold">
          kalakaar<span className="text-[#A46A4E]">.</span>
        </Link>
        <Link to={`/artist/${artist.id}`} className="flex items-center gap-2 text-sm text-gray-600 hover:text-[#A46A4E]">
          <ArrowLeft size={16} />
          Back to artist
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl gap-8 py-10 lg:grid-cols-[0.7fr_1.3fr]">
        <aside className="h-fit rounded-2xl bg-white p-6 shadow-sm">
          {artist.image && <img src={artist.image} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />}
          <p className="mt-5 text-xs uppercase tracking-[0.2em] text-[#A46A4E]">{artist.category}</p>
          <h1 className="mt-2 font-serif text-2xl">{artist.name}</h1>
          <p className="mt-1 text-sm text-gray-500">{selectedService?.name}</p>
          <div className="mt-5 flex justify-between border-t border-[#EAE3D9] pt-4 text-sm">
            <span className="text-gray-500">Service price</span>
            <span className="font-semibold">{formatPrice(selectedService?.price)}</span>
          </div>
        </aside>

        <div className="rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <p className="text-xs uppercase tracking-[0.2em] text-[#A46A4E]">Booking request</p>
          <h2 className="mt-2 font-serif text-3xl">Tell us about your booking</h2>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            Your request will be sent to {artist.name}.
          </p>

          {!user ? (
            <p className="mt-7 rounded-xl bg-[#F7F3ED] p-5 text-sm text-gray-600">
              Log in to your customer account to request a booking.{' '}
              <Link to="/login" className="font-medium text-[#A46A4E] hover:underline">Log in</Link>
            </p>
          ) : !artist.services?.length ? (
            <p className="mt-7 rounded-xl bg-[#F7F3ED] p-5 text-sm text-gray-600">
              This artist has not added any bookable services yet.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
              <label className="block text-sm font-medium" htmlFor="booking-service">
                Service
                <select
                  id="booking-service"
                  value={serviceId}
                  onChange={event => setServiceId(event.target.value)}
                  required
                  className="mt-2 w-full rounded-xl border border-[#EAE3D9] bg-white px-4 py-3 font-normal"
                >
                  {artist.services.map(service => (
                    <option key={service.id} value={service.id}>{service.name} — {formatPrice(service.price)}</option>
                  ))}
                </select>
              </label>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium" htmlFor="customer-name">
                  Full name
                  <input id="customer-name" name="name" type="text" autoComplete="name" defaultValue={user.name || ''} required className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
                </label>
                <label className="text-sm font-medium" htmlFor="customer-phone">
                  Phone number
                  <input id="customer-phone" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone || ''} required className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
                </label>
              </div>

              <label className="block text-sm font-medium" htmlFor="customer-address">
                Street address
                <input id="customer-address" name="address" type="text" autoComplete="street-address" required className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
              </label>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium" htmlFor="customer-city">
                  City
                  <input id="customer-city" name="city" type="text" autoComplete="address-level2" required className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
                </label>
                <label className="text-sm font-medium" htmlFor="customer-postal-code">
                  PIN code
                  <input id="customer-postal-code" name="postalCode" type="text" autoComplete="postal-code" className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
                </label>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium" htmlFor="booking-date">
                  Preferred date
                  <input id="booking-date" name="bookingDate" type="date" min={getTodayDate()} value={date} onChange={event => { setDate(event.target.value); setTimeSlot(''); }} required className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
                </label>
                <label className="text-sm font-medium" htmlFor="booking-slot">
                  Available time
                  <select id="booking-slot" value={timeSlot} onChange={event => setTimeSlot(event.target.value)} required disabled={!date || !availableSlots.length} className="mt-2 w-full rounded-xl border border-[#EAE3D9] bg-white px-4 py-3 font-normal">
                    <option value="">{date ? 'Select an available time' : 'Select a date first'}</option>
                    {availableSlots.map(slot => <option key={slot} value={slot}>{slot}</option>)}
                  </select>
                  {date && !availableSlots.length && <span className="mt-1 block text-xs text-gray-500">No times listed for this date.</span>}
                </label>
              </div>

              <label className="block text-sm font-medium" htmlFor="booking-notes">
                Tell the artist about your idea <span className="font-normal text-gray-500">(optional)</span>
                <textarea id="booking-notes" name="notes" rows="4" maxLength={1000} className="mt-2 w-full resize-y rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]" />
              </label>

              <button type="submit" disabled={isSubmitting || !availableSlots.length} className="w-full rounded-xl bg-[#A46A4E] px-6 py-3.5 text-sm font-medium text-white hover:bg-[#8E573D] disabled:cursor-not-allowed disabled:opacity-60">
                {isSubmitting ? 'Sending request...' : 'Submit booking request'}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
