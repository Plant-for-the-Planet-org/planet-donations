import React, {
  ChangeEvent,
  Dispatch,
  ReactElement,
  SetStateAction,
} from "react";
import CustomIcon from "../../../../public/assets/icons/CustomIcon";
import { QueryParamContext } from "../../../Layout/QueryParamContext";
import DownArrowIcon from "../../../../public/assets/icons/DownArrowIcon";
import getFormattedCurrency from "../../../Utils/getFormattedCurrency";
import themeProperties from "../../../../styles/themeProperties";
import { useTranslation } from "next-i18next";
import TreeCostLoader from "../../../Common/ContentLoaders/TreeCostLoader";
import LeafIcon from "../../../../public/assets/icons/LeafIcon";
import PlantPotIcon from "../../../../public/assets/icons/PlantPotIcon";
import TreeIcon from "../../../../public/assets/icons/TreeIcon";
import TwoLeafIcon from "../../../../public/assets/icons/TwoLeafIcon";
import { useRouter } from "next/router";
import { OptionsEntity } from "../../../Common/Types";

const FALLBACK_QUANTITIES = [10, 20, 50, 150];

interface Props {
  setopenCurrencyModal: Dispatch<SetStateAction<boolean>>;
}

function TreeDonation({ setopenCurrencyModal }: Props): ReactElement {
  const { t, i18n } = useTranslation(["common", "country"]);

  const optionIcons = [
    <LeafIcon key="leaf" />,
    <TwoLeafIcon key="two-leaf" />,
    <PlantPotIcon key="plant-pot" />,
    <TreeIcon key="tree" />,
  ];

  const {
    isGift,
    quantity,
    setquantity,
    currency,
    paymentSetup,
    giftDetails,
    isPlanetCashActive,
    isSupportedDonation,
    frequency,
    retainQuantityValue,
  } = React.useContext(QueryParamContext);

  const router = useRouter();

  const frequencySetup = paymentSetup?.frequencies?.[frequency];

  // The project's own plans come from the API; the fixed list is only a fallback for a project that has none.
  const apiOptions = (frequencySetup?.options ?? []).filter(
    (option): option is OptionsEntity & { quantity: number } =>
      typeof option.quantity === "number" && option.quantity > 0,
  );
  const treeSelectionOptions = (
    apiOptions.length > 0
      ? apiOptions.map((option) => option.quantity)
      : FALLBACK_QUANTITIES
  ).map((optionQuantity, index) => ({
    quantity: optionQuantity,
    iconFile: optionIcons[Math.min(index, optionIcons.length - 1)],
  }));
  const presetQuantities = treeSelectionOptions.map(
    (option) => option.quantity,
  );
  const minQuantity = Math.max(1, frequencySetup?.minQuantity ?? 1);

  const [customTreeInputValue, setCustomTreeInputValue] = React.useState("");

  const [isCustomDonation, setisCustomDonation] = React.useState(false);

  const setCustomTreeValue = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target) {
      if (e.target.value === "" || Number(e.target.value) < minQuantity) {
        setquantity(minQuantity);
      } else if (e.target.value.toString().length <= 12) {
        setquantity(Number(e.target.value));
      }
    }
  };

  React.useEffect(() => {
    if (!paymentSetup) return;
    const defaultOption = apiOptions.find((option) => option.isDefault);
    const newQuantity = retainQuantityValue
      ? quantity
      : router.query.units && Number(router.query.units) > 0
        ? Number(router.query.units)
        : defaultOption
          ? defaultOption.quantity
          : quantity;
    setquantity(newQuantity);
    if (presetQuantities.includes(newQuantity)) {
      setisCustomDonation(false);
      setCustomTreeInputValue("");
    } else {
      setisCustomDonation(true);
      setCustomTreeInputValue(newQuantity.toString());
    }
  }, [paymentSetup, frequency]);

  React.useEffect(() => {
    if (!presetQuantities.includes(quantity)) {
      setisCustomDonation(true);
      setCustomTreeInputValue(quantity.toString());
    }
  }, [quantity]);

  const customInputRef = React.useRef<HTMLInputElement>(null);
  return paymentSetup !== null ? (
    <div
      className={`donations-tree-selection ${
        isGift && giftDetails.recipientName === "" ? "display-none" : ""
      }`}
    >
      <div className="tree-selection-options-container">
        {treeSelectionOptions.map((option, key) => {
          return (
            <div
              onClick={() => {
                setquantity(option.quantity);
                setisCustomDonation(false);
                setCustomTreeInputValue("");
              }}
              key={key}
              className={`tree-selection-option mt-20 ${
                option.quantity === quantity && !isCustomDonation
                  ? "tree-selection-option-selected"
                  : ""
              }`}
            >
              {option.iconFile}
              <div className="tree-selection-option-text">
                <p>{option.quantity}</p>
                <span>
                  {t(paymentSetup.unitType, { count: option.quantity })}
                </span>
              </div>
            </div>
          );
        })}

        <div
          className={`tree-selection-option mt-20 custom-selection ${
            isCustomDonation ? "tree-selection-option-selected" : ""
          }`}
          onClick={() => {
            setisCustomDonation(true);
            customInputRef?.current?.focus();
          }}
        >
          <CustomIcon />
          <div className="tree-selection-option-text custom-tree-option">
            <input
              className={"custom-tree-input"}
              onInput={(e: ChangeEvent<HTMLInputElement>) => {
                // replaces any character other than number to blank
                e.target.value = e.target.value.replace(/[^0-9]/g, "");
                //  if length of input more than 12, display only 12 digits
                if (e.target.value.toString().length >= 12) {
                  e.target.value = e.target.value.toString().slice(0, 12);
                }
              }}
              value={customTreeInputValue}
              type="text"
              inputMode="numeric"
              pattern="\d*"
              onChange={(e) => {
                setCustomTreeValue(e);
                setCustomTreeInputValue(e.target.value);
              }}
              ref={customInputRef}
            />
            <span>
              {t(paymentSetup.unitType, {
                count: parseInt(customTreeInputValue),
              })}
            </span>
          </div>
        </div>
      </div>

      {!isSupportedDonation &&
        (paymentSetup && paymentSetup.unitCost ? (
          <p className="currency-selection mt-30">
            <button
              onClick={() => {
                // Lock the currency/country change if planetCash is active
                if (!isPlanetCashActive) setopenCurrencyModal(true);
              }}
              className="text-bold text-primary"
              style={{
                marginRight: "4px",
                ...(isPlanetCashActive && { cursor: "text" }),
              }}
              data-test-id="selectCurrency"
            >
              {currency}{" "}
              {!isPlanetCashActive && (
                <DownArrowIcon color={themeProperties.primaryColor} />
              )}
              {getFormattedCurrency(
                i18n.language,
                "",
                Number(paymentSetup.unitCost),
              )}{" "}
            </button>
            {t(`perUnit.${paymentSetup.unitType}`)}
          </p>
        ) : (
          <div className={"mt-20"}>
            <TreeCostLoader width={150} />
          </div>
        ))}
    </div>
  ) : (
    <></>
  );
}

export default TreeDonation;
