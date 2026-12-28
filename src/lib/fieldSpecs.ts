import { BASELINE_INPUTS, type CalculatorInputs } from './calculator'

export interface FieldSpec {
  key: keyof CalculatorInputs
  label: string
  min: number
  max: number
  step: number
  format: 'currency' | 'percent' | 'number'
  help?: string
}

export const EXAMPLES: Record<string, CalculatorInputs> = {
  'Starting numbers': { ...BASELINE_INPUTS },
  'Strong stock market (10%)': { ...BASELINE_INPUTS, stockReturnRate: 0.1 },
  'Strong stocks and home prices': {
    ...BASELINE_INPUTS,
    stockReturnRate: 0.1,
    homeAppreciationRate: 0.045,
  },
}

/** Controls that need more than one input. Everything else is a plain field. */
export type SpecialField = 'downPayment' | 'mortgageTermYears' | 'maintenance'

/** A field in the main list. A slider suits the settings people play with. */
export type MainField = SpecialField | (FieldSpec & { slider?: boolean })

export interface FieldGroup {
  id: 'buy' | 'rent' | 'both'
  title: string
  /** What moves the answer most, always on screen. */
  main: MainField[]
  /** The rest, in a closed section underneath. */
  fine: FieldSpec[]
}

const money = (key: FieldSpec['key'], label: string, max: number, step: number, help?: string, min = 0): FieldSpec => ({ key, label, min, max, step, format: 'currency', help })
const percent = (key: FieldSpec['key'], label: string, max: number, step: number, help?: string, min = 0): FieldSpec => ({ key, label, min, max, step, format: 'percent', help })

export const FIELD_GROUPS: FieldGroup[] = [
  {
    id: 'buy', title: 'Buy',
    main: [
      { ...money('homePrice', 'Home price', 2500000, 10000, undefined, 50000), slider: true },
      'downPayment',
      { ...percent('mortgageInterestRate', 'Mortgage rate', 0.14, 0.0005), slider: true },
      { ...percent('homeAppreciationRate', 'Home price growth', 0.1, 0.001, undefined, -0.03), slider: true },
      'mortgageTermYears',
      percent('propertyTaxRate', 'Property tax', 0.04, 0.0005, 'Of home value, yearly.'),
      'maintenance',
      money('hoaMonthly', 'HOA', 3000, 25, 'Per month.'),
      money('roomRentMonthly', 'Rent from roommates', 10000, 50, 'Per month, after tax and empty months. Grows with rent.'),
    ],
    fine: [
      money('homeownersInsuranceAnnual', 'Home insurance', 20000, 100, 'Per year.'),
      money('buyerClosingCosts', 'Closing costs', 100000, 1000, 'Paid once when you buy.'),
      percent('sellingCostRate', 'Selling costs', 0.12, 0.005, 'Of the sale price.'),
      money('pmiAnnual', 'PMI', 15000, 100, 'Per year, until the loan drops to 80% of the home’s value.'),
      money('extraMortgagePaymentMonthly', 'Extra payment', 10000, 100, 'Extra principal each month.'),
      { key: 'refinanceYear', label: 'Refinance in year', min: 0, max: 40, step: 1, format: 'number', help: '0 means never.' },
      percent('refinanceInterestRate', 'Refinance rate', 0.14, 0.0005),
      money('renovationCosts', 'Renovation', 500000, 5000, 'Once, in year one. Adds no home value.'),
      money('annualCapitalImprovements', 'Improvements', 50000, 500, 'Per year.'),
      percent('maintenanceInflationRate', 'Maintenance growth', 0.12, 0.005, 'On top of home price growth, unless you set a dollar amount.'),
      percent('homeownersInsuranceInflationRate', 'Home insurance growth', 0.12, 0.005),
      percent('hoaInflationRate', 'HOA growth', 0.12, 0.005),
      percent('homeCapitalGainsTaxRate', 'Tax on home gains', 0.5, 0.01, 'When you sell, above the tax-free amount.'),
      money('capitalGainsExclusion', 'Tax-free home gain', 1000000, 10000),
      percent('mortgageInterestTaxBenefitRate', 'Mortgage interest tax back', 0.5, 0.01, 'Share of interest you get back.'),
      percent('propertyTaxBenefitRate', 'Property tax back', 0.5, 0.01, 'Share of property tax you get back, until the loan is paid off.'),
    ],
  },
  {
    id: 'rent', title: 'Rent',
    main: [
      { ...money('initialMonthlyRent', 'Monthly rent', 15000, 50), slider: true },
      { ...percent('rentInflationRate', 'Rent growth', 0.12, 0.001, undefined, -0.02), slider: true },
      money('renterInitialInvestment', 'Starting investment', 1500000, 5000, 'Normally the down payment plus closing costs.'),
    ],
    fine: [
      money('rentersInsuranceAnnual', 'Renters insurance', 3000, 25, 'Per year.'),
      percent('rentersInsuranceInflationRate', 'Renters insurance growth', 0.12, 0.005),
    ],
  },
  {
    id: 'both', title: 'Both',
    main: [
      { ...percent('stockReturnRate', 'Stock return', 0.18, 0.001, 'Before fees and tax.', -0.05), slider: true },
      money('additionalMonthlyInvestment', 'Invest monthly', 10000, 100, 'Either way, on top of housing.'),
      percent('inflationRate', 'Inflation', 0.12, 0.005, 'Only used to show today’s money.'),
    ],
    fine: [
      money('additionalAnnualInvestment', 'Invest yearly', 120000, 1000, 'Either way, at year end.'),
      percent('investmentManagementDrag', 'Investment fees', 0.03, 0.0005, 'Taken off the stock return.'),
      percent('investmentTaxRate', 'Tax on investment gains', 0.5, 0.01, 'Applied every year to gains.'),
    ],
  },
]
