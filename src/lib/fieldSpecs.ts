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

/** Always on screen, each with a slider. The down payment gets its own control. */
export const MAIN_FIELDS = {
  homePrice: { key: 'homePrice', label: 'Home price', min: 50000, max: 2500000, step: 10000, format: 'currency' },
  mortgageInterestRate: { key: 'mortgageInterestRate', label: 'Mortgage rate', min: 0, max: 0.14, step: 0.0005, format: 'percent' },
  initialMonthlyRent: { key: 'initialMonthlyRent', label: 'Monthly rent', min: 0, max: 15000, step: 50, format: 'currency' },
} satisfies Record<string, FieldSpec>

export interface FieldGroup {
  id: string
  title: string
  fields: FieldSpec[]
}

export const FIELD_GROUPS: FieldGroup[] = [
  {
    id: 'growth', title: 'Growth and returns', fields: [
      { key: 'homeAppreciationRate', label: 'Home price growth', min: -0.03, max: 0.1, step: 0.001, format: 'percent' },
      { key: 'rentInflationRate', label: 'Rent growth', min: -0.02, max: 0.12, step: 0.001, format: 'percent' },
      { key: 'stockReturnRate', label: 'Stock return', min: -0.05, max: 0.18, step: 0.001, format: 'percent', help: 'Before fees and tax.' },
      { key: 'inflationRate', label: 'Inflation', min: 0, max: 0.12, step: 0.005, format: 'percent', help: 'Only used to show today’s money.' },
    ],
  },
  {
    id: 'owning', title: 'Cost of owning', fields: [
      { key: 'propertyTaxRate', label: 'Property tax', min: 0, max: 0.04, step: 0.0005, format: 'percent', help: 'Of the home’s value, each year.' },
      { key: 'homeownersInsuranceAnnual', label: 'Home insurance', min: 0, max: 20000, step: 100, format: 'currency', help: 'Per year.' },
      { key: 'hoaMonthly', label: 'HOA', min: 0, max: 3000, step: 25, format: 'currency', help: 'Per month.' },
      { key: 'renovationCosts', label: 'Renovation', min: 0, max: 500000, step: 5000, format: 'currency', help: 'Once, in year one. Adds no home value.' },
      { key: 'annualCapitalImprovements', label: 'Improvements', min: 0, max: 50000, step: 500, format: 'currency', help: 'Per year.' },
    ],
  },
  {
    id: 'loan', title: 'Loan, buying and selling', fields: [
      { key: 'buyerClosingCosts', label: 'Closing costs', min: 0, max: 100000, step: 1000, format: 'currency', help: 'Paid once when you buy.' },
      { key: 'sellingCostRate', label: 'Selling costs', min: 0, max: 0.12, step: 0.005, format: 'percent', help: 'Of the sale price.' },
      { key: 'extraMortgagePaymentMonthly', label: 'Extra payment', min: 0, max: 10000, step: 100, format: 'currency', help: 'Extra principal each month.' },
      { key: 'pmiAnnual', label: 'PMI', min: 0, max: 15000, step: 100, format: 'currency', help: 'Per year, until the loan drops to 80% of the home’s value.' },
      { key: 'refinanceYear', label: 'Refinance in year', min: 0, max: 40, step: 1, format: 'number', help: '0 means never.' },
      { key: 'refinanceInterestRate', label: 'Refinance rate', min: 0, max: 0.14, step: 0.0005, format: 'percent' },
    ],
  },
  {
    id: 'investing', title: 'Renting and investing', fields: [
      { key: 'rentersInsuranceAnnual', label: 'Renters insurance', min: 0, max: 3000, step: 25, format: 'currency', help: 'Per year.' },
      { key: 'renterInitialInvestment', label: 'Renter starts with', min: 0, max: 1500000, step: 5000, format: 'currency', help: 'Normally the down payment plus closing costs, invested instead.' },
      { key: 'additionalMonthlyInvestment', label: 'Invest monthly', min: 0, max: 10000, step: 100, format: 'currency', help: 'Either way, on top of housing.' },
      { key: 'additionalAnnualInvestment', label: 'Invest yearly', min: 0, max: 120000, step: 1000, format: 'currency', help: 'Either way, at year end.' },
      { key: 'investmentManagementDrag', label: 'Investment fees', min: 0, max: 0.03, step: 0.0005, format: 'percent', help: 'Taken off the stock return.' },
    ],
  },
  {
    id: 'taxes', title: 'Taxes', fields: [
      { key: 'investmentTaxRate', label: 'Tax on investment gains', min: 0, max: 0.5, step: 0.01, format: 'percent', help: 'Applied every year to gains.' },
      { key: 'homeCapitalGainsTaxRate', label: 'Tax on home gains', min: 0, max: 0.5, step: 0.01, format: 'percent', help: 'When you sell, above the tax-free amount.' },
      { key: 'capitalGainsExclusion', label: 'Tax-free home gain', min: 0, max: 1000000, step: 10000, format: 'currency' },
      { key: 'mortgageInterestTaxBenefitRate', label: 'Mortgage interest tax back', min: 0, max: 0.5, step: 0.01, format: 'percent', help: 'Share of interest you get back.' },
      { key: 'propertyTaxBenefitRate', label: 'Property tax back', min: 0, max: 0.5, step: 0.01, format: 'percent', help: 'Share of property tax you get back.' },
    ],
  },
  {
    id: 'increases', title: 'Yearly cost increases', fields: [
      { key: 'maintenanceInflationRate', label: 'Maintenance', min: 0, max: 0.12, step: 0.005, format: 'percent', help: 'On top of home price growth, unless you set a dollar amount.' },
      { key: 'homeownersInsuranceInflationRate', label: 'Home insurance', min: 0, max: 0.12, step: 0.005, format: 'percent' },
      { key: 'hoaInflationRate', label: 'HOA', min: 0, max: 0.12, step: 0.005, format: 'percent' },
      { key: 'rentersInsuranceInflationRate', label: 'Renters insurance', min: 0, max: 0.12, step: 0.005, format: 'percent' },
    ],
  },
]
