/*
 * Copyright (c) 2024 The Ontario Institute for Cancer Research. All rights reserved
 *
 * This program and the accompanying materials are made available under the terms of
 * the GNU Affero General Public License v3.0. You should have received a copy of the
 * GNU Affero General Public License along with this program.
 *  If not, see <http://www.gnu.org/licenses/>.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
 * OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT
 * SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
 * INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED
 * TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS;
 * OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
 * IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN
 * ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import {
	DEFAULT_DELIMITER,
	failure,
	failWith,
	success,
	TypeUtils,
	type ArrayDataValue,
	type DataRecord,
	type DataRecordValue,
	type Dictionary,
	type Result,
	type Schema,
	type SchemaField,
	type SchemaFieldValueType,
	type UnprocessedDataRecord,
} from '@overture-stack/lectern-dictionary';
import type {
	ParseDictionaryData,
	ParseDictionaryFailure,
	ParseDictionaryResult,
	ParseFieldError,
	ParseRecordResult,
	ParseSchemaError,
	ParseSchemaResult,
} from './ParseValuesResult';
import { INVALID_ARRAY_ITEM_MESSAGE, normalizeFieldValue, trimStringValue } from '../normalizeValues/normalizeValues';

const { isInteger, isNumber } = TypeUtils;

/* === Type Specific conversion functions === */
// Each converter trims its input before converting. This matters for numbers since `Number` converts a whitespace only
// string to `0` instead of failing.

const convertString = (value: string): Result<string> => {
	const trimmedValue = trimStringValue(value);
	if (trimmedValue === '') {
		return failure('Empty value.');
	}

	return success(trimmedValue);
};
const convertNumber = (value: string): Result<number> => {
	const errorText = 'Not a valid number.';
	const trimmedValue = trimStringValue(value);
	if (trimmedValue === '') {
		return failure(errorText);
	}
	const output = Number(trimmedValue);
	return isNumber(output) ? success(output) : failure(errorText);
};
const convertInteger = (value: string): Result<number> => {
	const errorText = 'Not a valid number.';
	const trimmedValue = trimStringValue(value);
	if (trimmedValue === '') {
		return failure(errorText);
	}
	const output = Number(trimmedValue);
	return isInteger(output) ? success(output) : failure(errorText);
};
const convertBoolean = (value: string): Result<boolean> => {
	const formatted = trimStringValue(value).toLowerCase();
	return (
		formatted === 'true' ? success(true)
		: formatted === 'false' ? success(false)
		: failure('Not a valid boolean.')
	);
};
const fieldConverters = {
	boolean: convertBoolean,
	integer: convertInteger,
	number: convertNumber,
	string: convertString,
} as const satisfies Record<SchemaFieldValueType, Function>;

/* === Convert functions for single and array values === */

const convertValue = (value: string, fieldDefinition: SchemaField): Result<DataRecordValue> => {
	// Empty values are treated as `undefined`
	if (trimStringValue(value) === '') {
		return success(undefined);
	}
	return fieldConverters[fieldDefinition.valueType](value);
};

const convertArrayValue = (value: string, fieldDefinition: SchemaField): Result<ArrayDataValue> => {
	/**
	 * Locally scoped function that will use a function from `fieldConverters` to convert every value in the array.
	 * */
	const convertSplitValues = <T>(
		splitValues: string[],
		conversionFunction: (value: string) => Result<T>,
	): Result<T[]> => {
		const results = splitValues.map(conversionFunction);
		const output: T[] = [];
		for (const result of results) {
			if (!result.success) {
				return failure(INVALID_ARRAY_ITEM_MESSAGE);
			}
			output.push(result.data);
		}
		return success(output);
	};

	/* === Start of convertArrayValue logic === */
	const { valueType } = fieldDefinition;
	const delimiter = fieldDefinition.delimiter !== undefined ? fieldDefinition.delimiter : DEFAULT_DELIMITER;

	// The whole value is trimmed before splitting so whitespace at its start and end is not split into empty items when
	// the delimiter is a whitespace character.
	const trimmedValue = trimStringValue(value);
	if (trimmedValue === '') {
		return success([]);
	}

	const splitValues = trimmedValue.split(delimiter);
	// Behold a usless switch, the whole purpose of which is to convince TS that the dataType has a single, known value,
	// and therefore the output string has a single, known value.
	switch (valueType) {
		case 'boolean': {
			return convertSplitValues(splitValues, fieldConverters[valueType]);
		}
		case 'integer': {
			return convertSplitValues(splitValues, fieldConverters[valueType]);
		}
		case 'number': {
			return convertSplitValues(splitValues, fieldConverters[valueType]);
		}
		case 'string': {
			return convertSplitValues(splitValues, fieldConverters[valueType]);
		}
	}
};

/**
 * Parse the string value for a field and convert it to the type defined in the fieldDefinition. The converted value is
 * then normalized the same way as `normalizeFieldValue`: strings are trimmed and matched to the formatting of the
 * field's codeList values.
 *
 * An empty or whitespace only value is parsed as `undefined` for a single value field, and as `[]` for an array field.
 *
 * If the field is an array, this will split the field into separate values and attempt to convert each of those values.
 * If any of the values in the array cannot be converted, the entire value parsing process will fail.
 */
export function parseFieldValue(value: string, fieldDefinition: SchemaField): Result<DataRecordValue> {
	const { isArray } = fieldDefinition;
	const conversionResult = isArray ? convertArrayValue(value, fieldDefinition) : convertValue(value, fieldDefinition);
	if (!conversionResult.success) {
		return conversionResult;
	}
	return normalizeFieldValue(conversionResult.data, fieldDefinition);
}

/**
 * Parse string values and convert them to properly typed values for fields from their schema definition.
 *
 * If there are any type errors found during conversion, this will return a failed `Result`
 * with a list of the `ConvertTypeErrors`.
 *
 * If a field is in the record that is not found in the schema, this will return a faile `Result`
 * indicating the unrecognized field. Its value will remain a string without any conversion.
 */
export function parseRecordValues(record: UnprocessedDataRecord, schema: Schema): ParseRecordResult {
	const errors: ParseFieldError[] = [];
	const output: DataRecord = {};

	for (const [fieldName, stringValue] of Object.entries(record)) {
		const fieldDefinition = schema.fields.find((field) => field.name === fieldName);
		if (!fieldDefinition) {
			// can't convert this field since no definition provided, we will put it in the output unconverted.
			output[fieldName] = stringValue;
			errors.push({
				reason: 'UNRECOGNIZED_FIELD',
				fieldName,
				fieldValue: stringValue,
			});
			continue;
		}
		const convertResult = parseFieldValue(stringValue, fieldDefinition);

		if (convertResult.success) {
			output[fieldName] = convertResult.data;
		} else {
			errors.push({
				reason: 'INVALID_VALUE_TYPE',
				fieldName,
				fieldValue: stringValue,
				isArray: !!fieldDefinition.isArray,
				valueType: fieldDefinition.valueType,
			});
			// add original string value as value for field in record since we couldnt convert
			output[fieldName] = stringValue;
		}
	}
	if (errors.length) {
		return failWith(`Errors were found while parsing record data.`, {
			record: output,
			errors,
		});
	}
	return success({ record: output });
}

/**
 *
 */
export function parseSchemaValues(records: UnprocessedDataRecord[], schema: Schema): ParseSchemaResult {
	const output: DataRecord[] = [];
	const errors: ParseSchemaError[] = [];

	records.forEach((record, recordIndex) => {
		const conversionResult = parseRecordValues(record, schema);

		output.push(conversionResult.data.record);
		if (!conversionResult.success) {
			errors.push({
				recordIndex,
				recordErrors: conversionResult.data.errors,
			});
		}
	});

	return errors.length ?
			failWith(`Errors were found while parsing schema data.`, { records: output, errors })
		:	success({ records: output });
}

/**
 *
 */
export function parseDictionaryValues(
	schemaData: Record<string, UnprocessedDataRecord[]>,
	dictionary: Dictionary,
): ParseDictionaryResult {
	const output: ParseDictionaryData = {};
	for (const [schemaName, records] of Object.entries(schemaData)) {
		const schema = dictionary.schemas.find((schema) => schema.name === schemaName);

		if (schema) {
			const result = parseSchemaValues(records, schema);
			if (result.success) {
				output[schemaName] = result;
			} else {
				output[schemaName] = failWith<ParseDictionaryFailure>(result.message, {
					reason: 'INVALID_RECORDS',
					...result.data,
				});
			}
		} else {
			output[schemaName] = failWith<ParseDictionaryFailure>(`There is no schema of this name in the dictionary.`, {
				reason: 'UNRECOGNIZED_SCHEMA',
				records,
			});
		}
	}
	const allSucceeded = Object.values(output).every((result) => result.success);
	return allSucceeded ? success(output) : failWith(`Errors were found while parsing dictionary data.`, output);
}
