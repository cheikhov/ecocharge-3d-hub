import React, { useState } from 'react';
import {
  Banknote,
  BatteryCharging,
  Bike,
  CheckCircle2,
  CreditCard,
  Laptop,
  Nfc,
  Smartphone,
  X,
  Zap,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_PAYMENT_STATE } from '../../utils/collisionHitboxes';

type PayMethod = 'card' | 'nfc' | 'cash';
type ChargeChoice = 'phone' | 'laptop' | 'bike' | 'scooter' | 'powerbank';

export const KioskPaymentModal: React.FC = () => {
  const {
    lang,
    showKioskModal,
    setShowKioskModal,
    triggerPhoneAnim,
    triggerLaptopAnim,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerPowerBankAnim,
    setActivePreset,
    powerOutage,
  } = useStationStore();

  const [payMethod, setPayMethod] = useState<PayMethod>('card');
  const [cashAmount, setCashAmount] = useState<number>(100);
  const [step, setStep] = useState<'pay' | 'processing' | 'choose'>('pay');
  const [selectedService, setSelectedService] = useState<ChargeChoice | null>(null);

  if (!showKioskModal) return null;

  const isFr = lang === 'fr';

  const handleClose = () => {
    setShowKioskModal(false);
    setStep('pay');
    setSelectedService(null);
    LIVE_PAYMENT_STATE.kioskActive = false;
    LIVE_PAYMENT_STATE.kioskApproved = false;
    LIVE_PAYMENT_STATE.kioskCardInsert = 0;
    LIVE_PAYMENT_STATE.kioskCashInsert = 0;
  };

  const handlePayTap = () => {
    if (powerOutage) return;
    setStep('processing');
    LIVE_PAYMENT_STATE.kioskActive = true;
    LIVE_PAYMENT_STATE.kioskMethod = payMethod;
    LIVE_PAYMENT_STATE.kioskCardInsert = payMethod === 'card' ? 0.92 : 0;
    LIVE_PAYMENT_STATE.kioskCashInsert = payMethod === 'cash' ? 0.92 : 0;

    window.setTimeout(() => {
      LIVE_PAYMENT_STATE.kioskApproved = true;
      setStep('choose');
    }, 950);
  };

  const handleChooseService = (choice: ChargeChoice) => {
    setSelectedService(choice);
    LIVE_PAYMENT_STATE.kioskSelectedService = choice;

    window.setTimeout(() => {
      setShowKioskModal(false);
      setStep('pay');
      setSelectedService(null);
      LIVE_PAYMENT_STATE.kioskActive = false;
      LIVE_PAYMENT_STATE.kioskApproved = false;
      LIVE_PAYMENT_STATE.kioskCardInsert = 0;
      LIVE_PAYMENT_STATE.kioskCashInsert = 0;

      if (choice === 'phone') {
        triggerPhoneAnim('outlet');
        setActivePreset('phone');
      } else if (choice === 'laptop') {
        triggerLaptopAnim('arrive');
        setActivePreset('laptop');
      } else if (choice === 'bike') {
        triggerBikeAnim('arrive');
        setActivePreset('bike');
      } else if (choice === 'scooter') {
        triggerScooterAnim('arrive');
        setActivePreset('scooter');
      } else if (choice === 'powerbank') {
        triggerPowerBankAnim();
        setActivePreset('powerbank');
      }
    }, 520);
  };

  const services: Array<{
    id: ChargeChoice;
    titleFr: string;
    titleEn: string;
    subFr: string;
    subEn: string;
    price: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'phone',
      titleFr: 'Téléphone (USB Rapide)',
      titleEn: 'Phone (Fast USB)',
      subFr: 'Prise USB-C / USB-A sur borne',
      subEn: 'Direct Kiosk USB-C / USB-A port',
      price: '30 DA',
      Icon: Smartphone,
    },
    {
      id: 'laptop',
      titleFr: 'PC Portable / Laptop (220 V)',
      titleEn: 'Laptop / PC (220 V AC)',
      subFr: 'Poste chêne + votre chargeur 220 V',
      subEn: 'Oak desk + plug your own 220V charger',
      price: '60 DA',
      Icon: Laptop,
    },
    {
      id: 'bike',
      titleFr: 'Vélo Électrique',
      titleEn: 'Electric Bike',
      subFr: 'Baie gauche verrouillée + charge',
      subEn: 'Secured left bay lock + charging',
      price: '120 DA',
      Icon: Bike,
    },
    {
      id: 'scooter',
      titleFr: 'Trottinette Électrique',
      titleEn: 'Electric Scooter',
      subFr: 'Baie droite verrouillée + charge',
      subEn: 'Secured right bay lock + charging',
      price: '90 DA',
      Icon: Zap,
    },
    {
      id: 'powerbank',
      titleFr: 'Emprunter une Power Bank',
      titleEn: 'Borrow a Power Bank',
      subFr: 'Casier vitré · Emprunt & restitution',
      subEn: 'Glass locker · Borrow & return',
      price: '50 DA',
      Icon: BatteryCharging,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-slate-950/95 border border-white/15 shadow-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center">
              {payMethod === 'cash' ? (
                <Banknote className="w-4 h-4 text-emerald-300" />
              ) : (
                <CreditCard className="w-4 h-4 text-emerald-300" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold leading-tight">
                {isFr ? 'Terminal ECOCHARGE · Paiement & Choix' : 'ECOCHARGE Terminal · Pay & Charge'}
              </h3>
              <p className="text-[11px] text-white/55">
                {step === 'choose'
                  ? isFr
                    ? 'Paiement validé · Choisissez votre appareil'
                    : 'Payment approved · Select what to charge'
                  : isFr
                    ? 'Carte bancaire, Smartphone NFC ou Espèces (DA)'
                    : 'Bank Card, Smartphone NFC, or Cash (DZD)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {step === 'pay' && (
            <div className="space-y-4">
              {/* 3 Payment Options: Bank Card | Smartphone NFC | Cash (DZD) */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod('card')}
                  className={`p-2.5 rounded-2xl border text-left transition-all ${
                    payMethod === 'card'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                      : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-amber-300 mb-1.5" />
                  <div className="text-[11.5px] font-semibold leading-tight">
                    {isFr ? 'Carte' : 'Card'}
                  </div>
                  <div className="text-[9.5px] text-white/55 mt-0.5">Edahabia · CIB</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('nfc')}
                  className={`p-2.5 rounded-2xl border text-left transition-all ${
                    payMethod === 'nfc'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                      : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <Nfc className="w-4 h-4 text-sky-300 mb-1.5" />
                  <div className="text-[11.5px] font-semibold leading-tight">
                    {isFr ? 'NFC / QR' : 'Phone NFC'}
                  </div>
                  <div className="text-[9.5px] text-white/55 mt-0.5">Sans contact</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`p-2.5 rounded-2xl border text-left transition-all ${
                    payMethod === 'cash'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                      : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <Banknote className="w-4 h-4 text-emerald-300 mb-1.5" />
                  <div className="text-[11.5px] font-semibold leading-tight">
                    {isFr ? 'Espèces' : 'Cash (DZD)'}
                  </div>
                  <div className="text-[9.5px] text-white/55 mt-0.5">Billets · Pièces</div>
                </button>
              </div>

              {/* Visual Interactive Reader Slot */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-white/10 p-4 flex flex-col items-center text-center gap-2.5">
                {payMethod === 'card' && (
                  <>
                    <div className="w-28 h-16 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-400 p-2.5 shadow-lg flex flex-col justify-between text-slate-950">
                      <div className="w-5 h-3.5 rounded-sm bg-amber-100/90 border border-amber-700/40" />
                      <div className="text-[9px] font-bold tracking-wider text-left">EDAHABIA · CIB</div>
                    </div>
                    <div className="w-36 h-2 rounded-full bg-sky-400/30 border border-sky-400/60 shadow-[0_0_12px_rgba(56,189,248,0.5)]" />
                  </>
                )}

                {payMethod === 'nfc' && (
                  <div className="w-16 h-16 rounded-full bg-sky-500/15 border border-sky-400/40 flex items-center justify-center animate-pulse">
                    <Nfc className="w-8 h-8 text-sky-300" />
                  </div>
                )}

                {payMethod === 'cash' && (
                  <>
                    <div className="w-36 h-16 rounded-xl bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-600 p-2.5 shadow-lg border border-emerald-300/40 flex flex-col justify-between text-white">
                      <div className="flex items-center justify-between text-[9px] font-bold opacity-90">
                        <span>BANK OF ALGERIA</span>
                        <span>DZD</span>
                      </div>
                      <div className="text-lg font-black tracking-tight text-left leading-none">
                        {cashAmount} DA
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[50, 100, 200].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashAmount(amt)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all ${
                            cashAmount === amt
                              ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                              : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          {amt} DA
                        </button>
                      ))}
                    </div>
                    <div className="w-40 h-2 rounded-full bg-emerald-400/30 border border-emerald-400/60 shadow-[0_0_12px_rgba(52,211,153,0.55)]" />
                  </>
                )}

                <button
                  type="button"
                  disabled={powerOutage}
                  onClick={handlePayTap}
                  className="mt-1 w-full py-2.5 px-4 rounded-full bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 font-bold text-xs transition-all shadow-lg"
                >
                  {payMethod === 'card'
                    ? isFr
                      ? 'Insérer / Glisser la carte bancaire'
                      : 'Slide / Insert Bank Card'
                    : payMethod === 'nfc'
                      ? isFr
                        ? 'Approcher le smartphone (NFC)'
                        : 'Tap Smartphone on NFC Reader'
                      : isFr
                        ? `Insérer ${cashAmount} DA en espèces (monnaie rendue)`
                        : `Insert ${cashAmount} DA Cash (auto change)`}
                </button>
              </div>
            </div>
          )}

          {step === 'processing' && (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-12 h-12 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
              <div className="text-sm font-semibold text-emerald-300">
                {payMethod === 'card'
                  ? isFr
                    ? 'Lecture de la carte sur le TPE…'
                    : 'Reading card on terminal…'
                  : payMethod === 'nfc'
                    ? isFr
                      ? 'Validation sans contact NFC…'
                      : 'Validating contactless NFC…'
                    : isFr
                      ? `Vérification du billet de ${cashAmount} DA…`
                      : `Verifying ${cashAmount} DA banknote…`}
              </div>
            </div>
          )}

          {step === 'choose' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {payMethod === 'cash'
                    ? isFr
                      ? `${cashAmount} DA acceptés ! Choisissez votre appareil`
                      : `${cashAmount} DA accepted! Select what to charge`
                    : isFr
                      ? 'Paiement accepté ! Que souhaitez-vous recharger ?'
                      : 'Payment approved! What would you like to charge?'}
                </span>
              </div>

              <div className="space-y-1.5">
                {services.map(({ id, titleFr, titleEn, subFr, subEn, price, Icon }) => {
                  const chosen = selectedService === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleChooseService(id)}
                      className={`w-full p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                        chosen
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-white/5 hover:bg-white/12 border-white/10 text-white'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          chosen ? 'bg-slate-950/15 text-slate-950' : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold">{isFr ? titleFr : titleEn}</div>
                        <div className={`text-[10.5px] ${chosen ? 'text-slate-900/75' : 'text-white/55'}`}>
                          {isFr ? subFr : subEn}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          chosen ? 'bg-slate-950/15 text-slate-950' : 'bg-white/10 text-emerald-300'
                        }`}
                      >
                        {price}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
