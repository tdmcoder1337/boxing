import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar/navbar.jsx';
import Footer from '../../components/Footer/footer.jsx';
import Newsletter from '../../components/Newsletter/newsletter.jsx';
import { useAuth } from '../../context/authContext.jsx';
import './authPage.css';

const initialRegisterForm = {
  name: '',
  username: '',
  email: '',
  password: ''
};

const initialLoginForm = {
  username: '',
  password: ''
};

const initialResetForm = {
  username: '',
  email: '',
  code: '',
  password: '',
  confirmPassword: ''
};

function AuthPage() {
  const navigate = useNavigate();
  const { currentUser, isLoading, login, register, resetPassword, requestPasswordResetCode } = useAuth();
  const [mode, setMode] = useState('register');
  const [registerForm, setRegisterForm] = useState(initialRegisterForm);
  const [loginForm, setLoginForm] = useState(initialLoginForm);
  const [resetForm, setResetForm] = useState(initialResetForm);
  const [resetStage, setResetStage] = useState('request');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && currentUser) {
      navigate('/profile', { replace: true });
    }
  }, [currentUser, isLoading, navigate]);

  const handleRegisterChange = (event) => {
    const { name, value } = event.target;
    setRegisterForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleLoginChange = (event) => {
    const { name, value } = event.target;
    setLoginForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleResetChange = (event) => {
    const { name, value } = event.target;
    setResetForm((prev) => ({ ...prev, [name]: value }));
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setResetStage('request');
    setResetForm(initialResetForm);
    setError('');
    setSuccessMessage('');
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    if (registerForm.password.length < 6) {
      setError("Parol kamida 6 ta belgidan iborat bo'lishi kerak.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await register(registerForm);
      setSuccessMessage(response.message);
      setRegisterForm(initialRegisterForm);
      navigate('/profile');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendCodeSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!resetForm.username || !resetForm.email) {
      setError('Username va emailni kiriting.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await requestPasswordResetCode({
        username: resetForm.username,
        email: resetForm.email
      });
      setSuccessMessage(response.message);
      setResetStage('verify');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!resetForm.code) {
      setError('Iltimos, emailga yuborilgan kodni kiriting.');
      return;
    }

    if (resetForm.password.length < 6) {
      setError("Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak.");
      return;
    }

    if (resetForm.password !== resetForm.confirmPassword) {
      setError('Parollar bir xil emas.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await resetPassword({
        username: resetForm.username,
        email: resetForm.email,
        code: resetForm.code,
        password: resetForm.password
      });
      setSuccessMessage(response.message);
      setResetForm(initialResetForm);
      setResetStage('request');
      setLoginForm((prev) => ({
        ...prev,
        username: resetForm.username
      }));
      setMode('login');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsSubmitting(true);

    try {
      await login(loginForm);
      setLoginForm(initialLoginForm);
      navigate('/profile');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <Navbar />

      <section className="auth-hero">
        <div className="auth-hero__backdrop" />
        <div className="auth-hero__inner">
          <div className="auth-hero__copy">
            <span className="auth-hero__eyebrow">Boxing ID</span>
            <h1>Kirish va profil boshqaruvi endi bir joyda</h1>
            <p>
              Ism, username, email va parol bilan ro&apos;yxatdan o&apos;ting. Agar avval ro&apos;yxatdan
              o&apos;tgan bo&apos;lsangiz, username va parol bilan bir necha soniyada tizimga kiring.
            </p>

            <div className="auth-hero__points">
              <div>
                <strong>Tez va sodda kirish</strong>
                <span>Username va parol bilan bir necha soniyada tizimga kirasiz.</span>
              </div>
              <div>
                <strong>Parol himoyasi</strong>
                <span>Parol kamida 6 ta belgidan iborat bo&apos;lishi majburiy.</span>
              </div>
              <div>
                <strong>Profilni yangilash</strong>
                <span>Rasm, bio va ismni keyin profil sahifasidan o&apos;zgartirasiz.</span>
              </div>
            </div>
          </div>

          <div className="auth-card">
            <div className="auth-card__tabs">
              <button
                type="button"
                className={mode === 'register' ? 'is-active' : ''}
                onClick={() => switchMode('register')}
              >
                Ro&apos;yxatdan o&apos;tish
              </button>
              <button
                type="button"
                className={mode === 'login' ? 'is-active' : ''}
                onClick={() => switchMode('login')}
              >
                Kirish
              </button>
            </div>

            {mode === 'register' ? (
              <form className="auth-form" onSubmit={handleRegisterSubmit}>
                <h2>Yangi akkaunt ochish</h2>
                <label>
                  <span>Ism</span>
                  <input
                    name="name"
                    value={registerForm.name}
                    onChange={handleRegisterChange}
                    placeholder="Masalan, Muhammadsodiq"
                    required
                  />
                </label>
                <label>
                  <span>Foydalanuvchi nomi</span>
                  <input
                    name="username"
                    value={registerForm.username}
                    onChange={handleRegisterChange}
                    placeholder="username"
                    required
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    name="email"
                    value={registerForm.email}
                    onChange={handleRegisterChange}
                    placeholder="email@gmail.com"
                    required
                  />
                </label>
                <label>
                  <span>Parol</span>
                  <input
                    type="password"
                    name="password"
                    value={registerForm.password}
                    onChange={handleRegisterChange}
                    placeholder="Kamida 6 ta belgidan kam bo'lmasligi kerak"
                    minLength={6}
                    required
                  />
                </label>
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Yuborilmoqda...' : "Ro'yxatdan o'tish"}
                </button>
              </form>
            ) : null}

            {mode === 'login' ? (
              <form className="auth-form" onSubmit={handleLoginSubmit}>
                <h2>Akkauntga kirish</h2>
                <label>
                  <span>Foydalanuvchi nomi</span>
                  <input
                    name="username"
                    value={loginForm.username}
                    onChange={handleLoginChange}
                    placeholder="username"
                    required
                  />
                </label>
                <label>
                  <span>Parol</span>
                  <input
                    type="password"
                    name="password"
                    value={loginForm.password}
                    onChange={handleLoginChange}
                    placeholder="Parolingiz"
                    required
                  />
                </label>
                <button
                  type="button"
                  className="auth-form__link"
                  onClick={() => switchMode('reset')}
                >
                  Parolni unutdingizmi?
                </button>
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Tekshirilmoqda...' : 'Kirish'}
                </button>
              </form>
            ) : null}

            {mode === 'reset' ? (
              <form
                className="auth-form"
                onSubmit={resetStage === 'request' ? handleSendCodeSubmit : handleResetSubmit}
              >
                <h2>Parolni tiklash</h2>
                <p className="auth-form__description">
                  {resetStage === 'request'
                    ? "Username va ulangan email manzilingizni kiriting. Biz ularga kod yuboramiz."
                    : "Emailga kelgan kodni kiriting va yangi parol o'rnating."}
                </p>
                <label>
                  <span>Foydalanuvchi nomi</span>
                  <input
                    name="username"
                    value={resetForm.username}
                    onChange={handleResetChange}
                    placeholder="username"
                    required
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    name="email"
                    value={resetForm.email}
                    onChange={handleResetChange}
                    placeholder="email@gmail.com"
                    required
                  />
                </label>
                {resetStage === 'verify' ? (
                  <>
                    <label>
                      <span>Kod</span>
                      <input
                        name="code"
                        value={resetForm.code}
                        onChange={handleResetChange}
                        placeholder="Emailga yuborilgan kod"
                        required
                      />
                    </label>
                    <label>
                      <span>Yangi parol</span>
                      <input
                        type="password"
                        name="password"
                        value={resetForm.password}
                        onChange={handleResetChange}
                        placeholder="Yangi parol"
                        minLength={6}
                        required
                      />
                    </label>
                    <label>
                      <span>Yangi parolni tasdiqlang</span>
                      <input
                        type="password"
                        name="confirmPassword"
                        value={resetForm.confirmPassword}
                        onChange={handleResetChange}
                        placeholder="Parolni qayta kiriting"
                        minLength={6}
                        required
                      />
                    </label>
                  </>
                ) : null}
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? resetStage === 'request'
                      ? 'Kod yuborilmoqda...'
                      : 'Yangilanmoqda...'
                    : resetStage === 'request'
                    ? 'Kodni yuborish'
                    : 'Parolni yangilash'}
                </button>
                <button
                  type="button"
                  className="auth-form__secondary-button"
                  onClick={() => switchMode('login')}
                >
                  Kirishga qaytish
                </button>
              </form>
            ) : null}

            {error ? <p className="auth-card__message auth-card__message--error">{error}</p> : null}
            {successMessage ? (
              <p className="auth-card__message auth-card__message--success">{successMessage}</p>
            ) : null}
          </div>
        </div>
      </section>

      <Newsletter />
      <Footer />
    </main>
  );
}

export default AuthPage;
