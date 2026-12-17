import React, { ReactElement, useMemo } from "react";
import { QueryParamContext } from "../../Layout/QueryParamContext";
import GiftForm from "../Micros/GiftForm";
import { useTranslation } from "next-i18next";
import getFormattedCurrency from "../../Utils/getFormattedCurrency";
import { getMinimumAmountForCurrency } from "../../Utils/getExchange";
import { formatAmountForStripe } from "../../Utils/stripe/stripeHelpers";
import { NativePay } from "../PaymentMethods/PaymentRequestCustomButton";
import ButtonLoader from "../../Common/ContentLoaders/ButtonLoader";
import {
  createDonationFunction,
  payDonationFunction,
} from "../PaymentMethods/PaymentFunctions";
import PaymentProgress from "../../Common/ContentLoaders/Donations/PaymentProgress";
import SelectCurrencyModal from "./../Micros/SelectCurrencyModal";
import TaxDeductionOption from "./../Micros/TaxDeductionOption";
import Authentication from "./../Micros/Authentication";
import { useAuth0 } from "@auth0/auth0-react";
import DonationAmount from "../Micros/DonationAmount";
import TreeDonation from "../Micros/DonationTypes/TreeDonation";
import FundingDonations from "../Micros/DonationTypes/FundingDonations";
import FrequencyOptions from "../Micros/FrequencyOptions";
import { useRouter } from "next/router";
import BouquetDonations from "../Micros/DonationTypes/BouquetDonations";
import { CONTACT, THANK_YOU } from "src/Utils/donationStepConstants";
import Skeleton from "@mui/material/Skeleton";
import { apiRequest } from "../../Utils/api";
import PlanetCashSelector from "../Micros/PlanetCashSelector";
import cleanObject from "src/Utils/cleanObject";
import { APIError, handleError } from "@planet-sdk/common";
import {
  ContactDetails,
  Donation,
} from "@planet-sdk/common/build/types/donation";
import { PaymentMethod } from "@stripe/stripe-js/types/api/payment-methods";
import { PaymentRequest } from "@stripe/stripe-js/types/stripe-js/payment-request";
import { NON_GIFTABLE_PROJECT_PURPOSES } from "src/Utils/projects/constants";
import { isPlanetCashAllowed } from "src/Utils/donationOptions";

function DonationsForm(): ReactElement {
  const {
    isGift,
    quantity,
    currency,
    paymentSetup,
    stripePromise,
    projectDetails,
    country,
    giftDetails,
    isPaymentOptionsLoading,
    setPaymentType,
    setdonationID,
    isTaxDeductible,
    setShowErrorCard,
    queryToken,
    profile,
    frequency,
    tenant,
    isSignedUp,
    setTransferDetails,
    setRetainQuantityValue,
    isPlanetCashActive,
    onBehalf,
    onBehalfDonor,
    setDonation,
    setcountry,
    setcurrency,
    donation,
    setErrors,
    utmCampaign,
    utmMedium,
    utmSource,
    utmContent,
    utmTerm,
    fundraiserId,
    isPackageWanted,
    welcomePackageLanguage,
    setPaymentRequest,
    isSupportedDonation,
    supportedProjectId,
    getDonationBreakdown,
  } = React.useContext(QueryParamContext);
  const { t, i18n } = useTranslation(["common", "country", "donate"]);

  const [minAmt, setMinAmt] = React.useState(0);
  const [showFrequencyOptions, setShowFrequencyOptions] = React.useState(false);
  const { isLoading, isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [showDisablePlanetCashButton, setShowDisablePlanetCashButton] =
    React.useState(false);
  const router = useRouter();

  React.useEffect(() => {
    setPaymentRequest(null);
  }, []);

  React.useEffect(() => {
    if (isPlanetCashActive) {
      setPaymentRequest(null);
    }
  }, [isPlanetCashActive]);

  React.useEffect(() => {
    setMinAmt(getMinimumAmountForCurrency(currency));
  }, [currency]);

  React.useEffect(() => {
    // if the purpose is planet-cash (i.e Top-up PlanetCash) then lock the currency and country for transaction.
    // since transaction needs to happen in the same currency.

    if (projectDetails && profile) {
      if (profile?.planetCash) {
        if (projectDetails.purpose === "planet-cash") {
          setcountry(profile?.planetCash.country);
          setcurrency(profile?.planetCash.currency);
        }
      }
    }
  }, [projectDetails, profile]);

  React.useEffect(() => {
    if (paymentSetup && paymentSetup?.recurrency) {
      setShowFrequencyOptions(paymentSetup?.recurrency.supported);
    }
  }, [paymentSetup]);

  const [isPaymentProcessing, setIsPaymentProcessing] = React.useState(false);
  const [paymentError, setPaymentError] = React.useState(""); //TODOO - confirm and remove

  const canPayWithPlanetCash = isPlanetCashAllowed({
    profile,
    isSignedUp,
    projectDetails,
    isGift,
    giftDetails,
    planetCashGateway: paymentSetup?.gateways?.["planet-cash"],
    hasRecurringFrequenciesOnly:
      paymentSetup !== null && paymentSetup.frequencies["once"] === undefined,
  });

  const canSendDirectGift =
    projectDetails !== null &&
    !isSupportedDonation &&
    projectDetails.isGiftable &&
    projectDetails.purpose !== "membership" &&
    !NON_GIFTABLE_PROJECT_PURPOSES.includes(projectDetails.purpose);

  const hasDirectGift = giftDetails.type === "direct";
  const canSendInvitationGift =
    projectDetails !== null &&
    !isSupportedDonation &&
    projectDetails.isGiftable &&
    !NON_GIFTABLE_PROJECT_PURPOSES.includes(projectDetails.purpose) &&
    !hasDirectGift &&
    ((projectDetails?.purpose !== "membership" && frequency === "once") ||
      (projectDetails?.purpose === "membership" && frequency !== "once"));

  //Only used for native pay. Is this still applicable, or should this be removed?
  const onPaymentFunction = async (
    paymentMethod: PaymentMethod,
    paymentRequest: PaymentRequest,
  ) => {
    setPaymentType(paymentRequest._activeBackingLibraryName);

    const fullName = String(paymentMethod.billing_details.name).split(" ");
    const firstName = fullName[0];
    fullName.shift();
    const lastName = String(fullName).replace(/,/g, " ");

    //TODOO - remove type annotations by typing ContactDetails/adding better typeguards
    const contactDetails: ContactDetails = {
      firstname: firstName,
      lastname: lastName,
      email: paymentMethod.billing_details.email as string,
      address: paymentMethod.billing_details.address?.line1 as string,
      zipCode: paymentMethod.billing_details.address?.postal_code as string,
      city: paymentMethod.billing_details.address?.city as string,
      country: paymentMethod.billing_details.address?.country as string,
      tin: "",
      companyname: "",
    };

    let token = null;
    if (
      (!isLoading && isAuthenticated) ||
      (queryToken && profile?.address) ||
      projectDetails?.purpose === "planet-cash"
    ) {
      token = queryToken ? queryToken : await getAccessTokenSilently();
    }

    if (projectDetails && paymentSetup) {
      await createDonationFunction({
        isTaxDeductible,
        country,
        projectDetails,
        paymentSetup,
        quantity,
        currency,
        contactDetails,
        isGift,
        giftDetails,
        setIsPaymentProcessing,
        setPaymentError,
        setdonationID,
        token,
        setShowErrorCard,
        frequency,
        tenant,
        locale: i18n.language,
        utmCampaign,
        utmMedium,
        utmSource,
        utmContent,
        utmTerm,
        fundraiserId,
        isPackageWanted,
        welcomePackageLanguage,
        isSupportedDonation,
        supportedProjectId,
        getDonationBreakdown,
      }).then(async (res) => {
        if (res) {
          let token = null;
          if ((!isLoading && isAuthenticated) || queryToken) {
            token = queryToken ? queryToken : await getAccessTokenSilently();
          }

          payDonationFunction({
            gateway: "stripe",
            method: "card", // Hard coding card here since we only have card enabled in gpay and apple pay
            providerObject: paymentMethod, // payment method
            setIsPaymentProcessing,
            setPaymentError,
            t,
            paymentSetup,
            donationID: res.id,
            contactDetails,
            token,
            country,
            setShowErrorCard,
            router,
            tenant,
            locale: i18n.language,
            setTransferDetails,
          });
        }
      });
    }
  };

  const [openCurrencyModal, setopenCurrencyModal] = React.useState(false);

  const donationSelection = () => {
    switch (projectDetails?.purpose) {
      case "funds":
      case "planet-cash":
      case "membership":
      case "academy":
      case "endowment":
      case "forest-protection":
      case "sponsorship":
        return <FundingDonations setopenCurrencyModal={setopenCurrencyModal} />;
      case "conservation":
      case "bouquet":
        return <BouquetDonations setopenCurrencyModal={setopenCurrencyModal} />;
      case "trees":
      default:
        return <TreeDonation setopenCurrencyModal={setopenCurrencyModal} />;
    }
  };

  const paymentAmount = useMemo(() => {
    if (!paymentSetup) return 0;

    if (isSupportedDonation) {
      const { totalAmount } = getDonationBreakdown();
      return totalAmount;
    }
    return paymentSetup.unitCost * quantity;
  }, [isSupportedDonation, getDonationBreakdown, paymentSetup, quantity]);

  // The tree picker lets donors type fewer trees than the project's minimum, so the pay buttons are hidden here instead. Other purposes store amounts as fractions of a unit, so this check is for trees only.
  // PlanetCash fees are paid when the wallet is topped up, so the project's minimum does not apply; 1 tree still blocks an empty field.
  const minQuantity = isPlanetCashActive
    ? 1
    : (paymentSetup?.frequencies?.[frequency]?.minQuantity ?? 1);
  const isBelowMinQuantity =
    projectDetails?.purpose === "trees" && quantity < minQuantity;
  // PlanetCash only pays one-time donations, and the selector only shows for logged in donors with a PlanetCash account.
  const canSkipMinWithPlanetCash =
    canPayWithPlanetCash &&
    !!profile?.planetCash &&
    frequency === "once" &&
    quantity > 0;

  let paymentLabel = "";

  if (paymentSetup && currency && projectDetails) {
    switch (projectDetails.purpose) {
      case "trees":
        paymentLabel = t("treesInCountry", {
          treeCount: quantity,
        });
        break;
      case "funds":
      case "membership":
      case "academy":
      case "endowment":
      case "forest-protection":
      case "sponsorship":
        paymentLabel = t("fundingPaymentLabel", {
          amount: getFormattedCurrency(i18n.language, currency, paymentAmount),
        });
        break;
      case "planet-cash":
        paymentLabel = t("pcashPaymentLabel", {
          amount: getFormattedCurrency(i18n.language, currency, paymentAmount),
        });
        break;
      case "bouquet":
      case "conservation":
        paymentLabel = t("bouquetPaymentLabel", {
          amount: getFormattedCurrency(i18n.language, currency, paymentAmount),
        });
        break;
      default:
        paymentLabel = t("treesInCountry", {
          treeCount: quantity,
        });
        break;
    }
  }

  const handlePlanetCashDonate = async () => {
    if (projectDetails && paymentSetup) {
      setShowDisablePlanetCashButton(true);

      const _metadata = {
        utm_campaign: utmCampaign,
        utm_medium: utmMedium,
        utm_source: utmSource,
        utm_content: utmContent,
        utm_term: utmTerm,
        ...(fundraiserId && { fundraiser: { id: fundraiserId } }),
      };

      // Determine if gift info is complete
      const isDirectGiftComplete =
        giftDetails.type === "direct" && giftDetails.recipient.length > 0;

      const isInvitationGiftComplete =
        giftDetails.type === "invitation" &&
        giftDetails.recipientName.length > 0;

      // Set _gift to null if incomplete, otherwise construct gift object
      const _gift = isDirectGiftComplete
        ? {
            type: "direct",
            recipient: giftDetails.recipient,
          }
        : isInvitationGiftComplete
          ? {
              type: "invitation",
              recipientName: giftDetails.recipientName,
              recipientEmail: giftDetails.recipientEmail,
              message: giftDetails.message,
            }
          : null;

      let donationData;

      if (isSupportedDonation && supportedProjectId && getDonationBreakdown) {
        const { mainProjectQuantity, supportAmount, mainProjectAmount } =
          getDonationBreakdown();

        donationData = {
          purpose: "composite",
          lineItems: [
            {
              project: projectDetails.id,
              units: mainProjectQuantity,
              amount: mainProjectAmount,
            },
            {
              project: supportedProjectId,
              amount: supportAmount,
            },
          ],
          prePaid: true,
          metadata: _metadata,
          // Note: Gifts are not supported for composite/supported donations.
        };
      } else {
        // Handle regular donations (existing logic)
        donationData = {
          purpose: projectDetails.purpose,
          project: projectDetails.id,
          prePaid: true,
          metadata: _metadata,
          ...(projectDetails.purpose === "trees" ||
          projectDetails.purpose === "conservation"
            ? { units: quantity }
            : {}),
          amount: quantity * paymentSetup.unitCost,
          ...(isGift && { gift: _gift }),
        };
      }

      const cleanedDonationData = cleanObject(donationData);

      const token = queryToken ? queryToken : await getAccessTokenSilently();

      // @method    POST
      // @endpoint  /app/donation

      try {
        const { data, status } = await apiRequest({
          url: "/app/donations",
          method: "POST",
          setShowErrorCard,
          data: cleanedDonationData,
          token,
          addIdempotencyKeyHeader: true,
          tenant,
          locale: i18n.language,
          headers: {
            "X-Locale": i18n.language,
          },
        });

        if (status === 200) {
          setDonation(data as Donation); //TODO - remove annotation by specifying type returned by apiRequest
          router.replace({
            query: { ...router.query, step: THANK_YOU },
          });
        }
      } catch (err) {
        setErrors(handleError(err as APIError));
        setShowDisablePlanetCashButton(false);
      }
    }
  };

  return isPaymentProcessing ? (
    <PaymentProgress isPaymentProcessing={isPaymentProcessing} />
  ) : projectDetails ? (
    <div className="right-panel-container">
      <div className="w-100">
        <Authentication />
        <div className="donations-tree-selection-step">
          <p className="title-text">{t("donate")}</p>
          {canPayWithPlanetCash && <PlanetCashSelector />}
          {(canSendDirectGift && hasDirectGift) || canSendInvitationGift ? (
            <div className="donations-gift-container mt-10">
              <GiftForm />
            </div>
          ) : (
            <></>
          )}
          {process.env.RECURRENCY &&
            showFrequencyOptions &&
            paymentSetup &&
            (!(onBehalf && onBehalfDonor.firstName === "") &&
            !(isGift && giftDetails.recipientName === "") ? (
              <div
                className={`donations-gift-container mt-10 ${
                  Object.keys(paymentSetup.frequencies).length == 2
                    ? "funds-frequency-container"
                    : ""
                }`}
              >
                <FrequencyOptions />
              </div>
            ) : isGift || onBehalf ? (
              <></>
            ) : (
              // TODO - remove if we never reach this code.
              <div className={`donations-gift-container mt-10 `}>
                <Skeleton variant="rectangular" width={"100%"} height={40} />
              </div>
            ))}
          {!(onBehalf && onBehalfDonor.firstName === "") && donationSelection()}
          {/* {!(isGift && giftDetails.recipientName === "") &&
            isPlanetCashActive && <OnBehalf />} */}
          {!isPlanetCashActive &&
            !(isGift && giftDetails.recipientName === "") && (
              <TaxDeductionOption />
            )}
          <div
            className={`${
              (isGift && giftDetails.recipientName === "") ||
              (onBehalf && onBehalfDonor.firstName === "")
                ? "display-none"
                : ""
            }`}
          >
            <div className={"horizontal-line"} />

            {(projectDetails.purpose === "trees" ||
              projectDetails.purpose === "conservation") && <DonationAmount />}

            {/* Hide NativePay if PlanetCash is active */}
            {/* 9 May 2023 - Apple Pay / Google Pay is disabled currently as it is not working correctly*/}
            {isBelowMinQuantity ? (
              <p className={"text-danger mt-20 text-center"}>
                {t("minTreeQuantity", { count: minQuantity })}
                {canSkipMinWithPlanetCash && (
                  <>
                    <br />
                    {t("minTreeQuantityPlanetCashHint")}
                  </>
                )}
              </p>
            ) : !isPlanetCashActive ? (
              paymentSetup && paymentSetup?.unitCost && projectDetails ? (
                minAmt && paymentAmount >= minAmt ? (
                  !isPaymentOptionsLoading &&
                  paymentSetup?.gateways?.stripe?.authorization
                    ?.stripePublishableKey &&
                  stripePromise &&
                  currency ? (
                    <NativePay
                      country={country}
                      currency={currency}
                      amount={formatAmountForStripe(
                        paymentAmount,
                        currency.toLowerCase(),
                      )}
                      onPaymentFunction={onPaymentFunction}
                      paymentSetup={paymentSetup}
                      continueNext={() => {
                        router.push(
                          {
                            query: { ...router.query, step: CONTACT },
                          },
                          undefined,
                          { shallow: true },
                        );
                        setRetainQuantityValue(true);
                      }}
                      isPaymentPage={false}
                      paymentLabel={paymentLabel}
                      frequency={frequency}
                      stripePromise={stripePromise}
                    />
                  ) : (
                    <div className="mt-20 w-100">
                      <ButtonLoader />
                    </div>
                  )
                ) : minAmt > 0 ? (
                  <p className={"text-danger mt-20 text-center"}>
                    {t("minDonate")}{" "}
                    <span>
                      {getFormattedCurrency(i18n.language, currency, minAmt)}
                    </span>
                  </p>
                ) : (
                  <div className="mt-20 w-100">
                    <ButtonLoader />
                  </div>
                )
              ) : (
                <div className="mt-20 w-100">
                  <ButtonLoader />
                </div>
              )
            ) : !showDisablePlanetCashButton ? (
              <button
                onClick={handlePlanetCashDonate}
                className="primary-button w-100 mt-30"
              >
                {t("donateWithPlanetCash")}
              </button>
            ) : (
              <>
                <button className="secondary-button w-100 mt-30">
                  {t("donateWithPlanetCash")}
                </button>
                {!donation && <PaymentProgress isPaymentProcessing={true} />}
              </>
            )}
          </div>
        </div>
      </div>

      <SelectCurrencyModal
        openModal={openCurrencyModal}
        handleModalClose={() => setopenCurrencyModal(false)}
      />
    </div>
  ) : (
    <></>
  );
}

export default DonationsForm;
