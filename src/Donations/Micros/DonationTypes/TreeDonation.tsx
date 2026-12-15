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

// Only used for a project that has no project plans of its own. This is currently most projects
const FALLBACK_QUANTITIES = [10, 20, 50, 150];

// The API sends no icon, so tiles get one by position. The backend sorts plans by quantity, so icons grow with the number of trees.
const OPTION_ICONS = [
  <LeafIcon key="leaf" />,
  <TwoLeafIcon key="two-leaf" />,
  <PlantPotIcon key="plant-pot" />,
  <TreeIcon key="tree" />,
];

const getIconForPosition = (index: number) =>
  OPTION_ICONS[Math.min(index, OPTION_ICONS.length - 1)];

// The custom box shows 0 trees as empty, not "0".
const toCustomInputValue = (quantity: number) =>
  quantity > 0 ? quantity.toString() : "";

// The "custom" project plan has no quantity, so it never becomes a tile.
const isPositiveNumber = (value: number | null): value is number =>
  typeof value === "number" && value > 0;

interface StartQuantityInput {
  keepCurrent: boolean;
  currentQuantity: number;
  quantityFromUrl: number;
  defaultPlanQuantity?: number | null;
}

function getStartQuantity({
  keepCurrent,
  currentQuantity,
  quantityFromUrl,
  defaultPlanQuantity,
}: StartQuantityInput): number {
  if (keepCurrent) return currentQuantity;
  if (quantityFromUrl > 0) return quantityFromUrl;
  if (defaultPlanQuantity) return defaultPlanQuantity;
  return currentQuantity;
}

interface Props {
  setopenCurrencyModal: Dispatch<SetStateAction<boolean>>;
}

function TreeDonation({ setopenCurrencyModal }: Props): ReactElement {
  const { t, i18n } = useTranslation(["common", "country"]);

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
  const projectPlans = frequencySetup?.options ?? [];
  const projectPlanQuantities = projectPlans
    .map((plan) => plan.quantity)
    .filter(isPositiveNumber);
  const presetQuantities =
    projectPlanQuantities.length > 0
      ? projectPlanQuantities
      : FALLBACK_QUANTITIES;
  const defaultPlanQuantity = projectPlans.find(
    (plan) => plan.isDefault && isPositiveNumber(plan.quantity),
  )?.quantity;

  const [isCustomDonation, setisCustomDonation] = React.useState(false);

  // The display comes from quantity, so the box always shows what payment uses. A quantity that is not a preset can only be shown in the custom field.
  const showCustom = isCustomDonation || !presetQuantities.includes(quantity);
  const customInputValue = showCustom ? toCustomInputValue(quantity) : "";

  // An empty box means 0 trees; DonationsForm shows the tree minimum. Do not add a floor here: the box shows quantity, so a floor would rewrite what the donor types.
  const setCustomTreeValue = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.value.length <= 12) {
      // The field can show as custom only because the quantity is not a preset, so set the flag here too; otherwise typing a preset number would select that preset.
      setisCustomDonation(true);
      setquantity(Number(e.target.value));
    }
  };

  const initializedProjectId = React.useRef<string | null>(null);

  React.useEffect(() => {
    // Choose the start quantity once per project. A later change of country or frequency keeps the donor's pick.
    if (!paymentSetup || initializedProjectId.current === paymentSetup.id)
      return;
    initializedProjectId.current = paymentSetup.id;
    const startQuantity = getStartQuantity({
      keepCurrent: retainQuantityValue,
      currentQuantity: quantity,
      quantityFromUrl: Number(router.query.units) || 0,
      defaultPlanQuantity,
    });
    setquantity(startQuantity);
    setisCustomDonation(false);
  }, [paymentSetup]);

  const customInputRef = React.useRef<HTMLInputElement>(null);
  return paymentSetup !== null ? (
    <div
      className={`donations-tree-selection ${
        isGift && giftDetails.recipientName === "" ? "display-none" : ""
      }`}
    >
      <div className="tree-selection-options-container">
        {presetQuantities.map((optionQuantity, index) => {
          return (
            <div
              onClick={() => {
                setquantity(optionQuantity);
                setisCustomDonation(false);
              }}
              key={index}
              className={`tree-selection-option mt-20 ${
                optionQuantity === quantity && !showCustom
                  ? "tree-selection-option-selected"
                  : ""
              }`}
            >
              {getIconForPosition(index)}
              <div className="tree-selection-option-text">
                <p>{optionQuantity}</p>
                <span>
                  {t(paymentSetup.unitType, { count: optionQuantity })}
                </span>
              </div>
            </div>
          );
        })}

        <div
          className={`tree-selection-option mt-20 custom-selection ${
            showCustom ? "tree-selection-option-selected" : ""
          }`}
          onClick={() => {
            // The input sits inside this tile, so only reset when switching from a preset.
            if (!showCustom) {
              setisCustomDonation(true);
              setquantity(0);
            }
            customInputRef?.current?.focus();
          }}
        >
          <CustomIcon />
          <div className="tree-selection-option-text custom-tree-option">
            <input
              className={"custom-tree-input"}
              onInput={(e: ChangeEvent<HTMLInputElement>) => {
                // Digits only, with no leading zeros, so 0 cannot be entered
                e.target.value = e.target.value
                  .replace(/[^0-9]/g, "")
                  .replace(/^0+/, "");
                //  if length of input more than 12, display only 12 digits
                if (e.target.value.toString().length >= 12) {
                  e.target.value = e.target.value.toString().slice(0, 12);
                }
              }}
              value={customInputValue}
              type="text"
              inputMode="numeric"
              pattern="\d*"
              onChange={setCustomTreeValue}
              ref={customInputRef}
            />
            <span>
              {t(paymentSetup.unitType, {
                count: showCustom ? quantity : 0,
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
