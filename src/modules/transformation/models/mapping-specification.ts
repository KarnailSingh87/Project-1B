export type TransformationDomain =
  | 'GENERAL_LEDGER'
  | 'ACCOUNTS_PAYABLE'
  | 'ACCOUNTS_RECEIVABLE'
  | 'COST_CENTER'
  | 'SALES_ORDERS'
  | 'FIXED_ASSETS'
  | 'BANK_STATEMENTS';

export interface FieldMappingDefinition {
  mappingId: string;
  domain: TransformationDomain;
  sourceSystem: string;
  sourceEntity: string;
  sourceField: string;
  targetSystem: string;
  targetEntity: string;
  targetField: string;
  sourceDatatype: string;
  targetDatatype: string;
  transformationLogic: string;
  validationRule: string;
  defaultNullHandling: string;
  exampleInput: unknown;
  exampleOutput: unknown;
  errorBehaviour: string;
}
