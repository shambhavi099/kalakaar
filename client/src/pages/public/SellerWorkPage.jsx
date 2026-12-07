import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ImagePlus } from 'lucide-react';
import Navbar from '../../components/marketplace/Navbar';
import useAuth from '../../context/useAuth';
import { auth } from '../../firebase';
import { deletePortfolioUpload, uploadPortfolioImage } from '../../api/cloudinary';
import { createPortfolioItem, getMyPortfolio } from '../../api/portfolio';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function formatPrice(price) {
  return `₹${Number(price).toLocaleString('en-IN')}`;
}

export default function SellerWorkPage() {
  const { user } = useAuth();
  const [portfolio, setPortfolio] = useState([]);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [image, setImage] = useState(null);
  const previewUrlRef = useRef('');
  const [preview, setPreview] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadPortfolio() {
      try {
        await auth.authStateReady();
        const firebaseUser = auth.currentUser;
        if (!firebaseUser) {
          throw new Error('Sign in with your registered seller account to manage your work.');
        }
        const items = await getMyPortfolio();
        if (active) setPortfolio(items);
      } catch (loadError) {
        if (active) setError(loadError.message || 'Unable to load your portfolio.');
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadPortfolio();
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  if (!user) return <Navigate to="/seller/login" replace />;
  if (user.audience !== 'artist') return <Navigate to="/profile" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (!image || !ALLOWED_IMAGE_TYPES.has(image.type)) {
      setError('Choose a JPG, PNG, WebP, or GIF image to upload.');
      return;
    }
    if (image.size > MAX_IMAGE_SIZE) {
      setError('Choose an image smaller than 5 MB.');
      return;
    }

    setIsSubmitting(true);
    let uploadedPublicId;
    try {
      await auth.authStateReady();
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        throw new Error('Sign in with your registered seller account to upload work.');
      }
      const uploadedImage = await uploadPortfolioImage(image);
      uploadedPublicId = uploadedImage.publicId;
      const createdItem = await createPortfolioItem({
        image: uploadedImage.image,
        publicId: uploadedImage.publicId,
        caption: title.trim(),
        price: Number(price)
      });
      setPortfolio(items => [createdItem, ...items]);
      setTitle('');
      setPrice('');
      setImage(null);
      setPreview('');
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
      setNotice('Your work has been added to your portfolio.');
    } catch (uploadError) {
      if (uploadedPublicId) {
        try {
          await deletePortfolioUpload(uploadedPublicId);
        } catch (cleanupError) {
          setError(`${uploadError.message} The uploaded image could not be removed: ${cleanupError.message}`);
          setIsSubmitting(false);
          return;
        }
      }
      setError(uploadError.message || 'Unable to upload your work.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F3ED] text-[#292621]">
      <Navbar />
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-10 md:px-12 md:py-14">
        <div>
          <Link to="/seller/dashboard" className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-[#A46A4E]">
            <ArrowLeft size={16} />
            Back to dashboard
          </Link>
          <h1 className="mt-5 font-serif text-3xl md:text-4xl">Your work</h1>
          <p className="mt-2 text-sm text-gray-600">Upload a piece and set the price customers can book it for.</p>
        </div>

        <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl bg-white p-6 shadow-sm md:p-8">
            <h2 className="font-serif text-2xl">Add work</h2>
            <label className="block text-sm font-medium" htmlFor="work-title">
              Work title
              <input
                id="work-title"
                value={title}
                onChange={event => setTitle(event.target.value)}
                maxLength={160}
                required
                className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]"
                placeholder="e.g. Bridal henna design"
              />
            </label>

            <label className="block text-sm font-medium" htmlFor="work-price">
              Price (INR)
              <input
                id="work-price"
                type="number"
                min="1"
                max="100000000"
                step="1"
                value={price}
                onChange={event => setPrice(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-[#EAE3D9] px-4 py-3 font-normal outline-none focus:border-[#A46A4E]"
                placeholder="2500"
              />
            </label>

            <label className="block text-sm font-medium" htmlFor="work-image">
              Image
              <input
                id="work-image"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={event => {
                  if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
                  const selectedImage = event.target.files?.[0] || null;
                  previewUrlRef.current = selectedImage ? URL.createObjectURL(selectedImage) : '';
                  setPreview(previewUrlRef.current);
                  setImage(selectedImage);
                }}
                required
                className="mt-2 block w-full rounded-xl border border-[#EAE3D9] px-4 py-3 text-sm font-normal file:mr-4 file:rounded-lg file:border-0 file:bg-[#F7F3ED] file:px-3 file:py-2 file:text-sm file:font-medium file:text-[#8E573D]"
              />
              <span className="mt-2 block text-xs font-normal text-gray-500">JPG, PNG, WebP, or GIF, up to 5 MB.</span>
            </label>

            {preview && (
              <img src={preview} alt="Preview of the work you are uploading" className="max-h-64 w-full rounded-xl object-cover" />
            )}

            {(error || notice) && (
              <p role={error ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                {error || notice}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#A46A4E] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#8E573D] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ImagePlus size={18} />
              {isSubmitting ? 'Uploading...' : 'Upload work'}
            </button>
          </form>

          <section className="rounded-3xl bg-white p-6 shadow-sm md:p-8">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif text-2xl">Your portfolio</h2>
              <span className="rounded-full bg-[#F7F3ED] px-3 py-1 text-sm text-gray-600">{portfolio.length}</span>
            </div>
            {isLoading ? (
              <p className="mt-6 text-sm text-gray-500">Loading your portfolio...</p>
            ) : portfolio.length ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {portfolio.map(item => (
                  <article key={item.id} className="overflow-hidden rounded-2xl border border-[#EAE3D9]">
                    <img src={item.image} alt={item.caption} className="aspect-[4/3] w-full object-cover" />
                    <div className="p-4">
                      <h3 className="font-medium">{item.caption}</h3>
                      <p className="mt-1 text-sm text-[#8E573D]">{formatPrice(item.price)}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-6 rounded-2xl border border-dashed border-[#D8CFC3] px-5 py-8 text-center text-sm text-gray-500">
                Your uploaded work will appear here.
              </p>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
