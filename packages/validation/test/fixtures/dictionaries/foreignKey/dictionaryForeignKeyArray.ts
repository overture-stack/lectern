import { Dictionary, Schema } from '@overture-stack/lectern-dictionary';
import { validateFixture } from '../../../testUtils/validateFixture';
import { schemaAllDataTypes } from '../../schema/schemaAllDataTypes';

const schemaWithArrayForeignKey = {
	name: 'string-array-matching-foreign-string',
	fields: [
		{
			name: 'string-array-with-foreign-key',
			valueType: 'string',
			isArray: true,
		},
	],
	restrictions: {
		foreignKey: [
			{
				schema: schemaAllDataTypes.name,
				mappings: [{ foreign: 'any-string', local: 'string-array-with-foreign-key' }],
			},
		],
	},
} as const satisfies Schema;

validateFixture(schemaWithArrayForeignKey, Schema, 'schemaWithArrayForeignKey is not a valid Schema');

export const dictionaryForeignKeyArray = {
	name: 'dictionary-array-foreign-key',
	schemas: [schemaAllDataTypes, schemaWithArrayForeignKey],
	version: '1.0',
} as const satisfies Dictionary;

validateFixture(dictionaryForeignKeyArray, Dictionary, 'dictionaryForeignKeyArray is not a valid Dictionary');
