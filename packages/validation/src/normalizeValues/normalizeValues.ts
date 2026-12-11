/*
 * Copyright (c) 2026 The Ontario Institute for Cancer Research. All rights reserved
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
	failure,
	failWith,
	success,
	type DataRecord,
	type DataRecordValue,
	type Result,
	type Schema,
	type SchemaField,
} from '@overture-stack/lectern-dictionary';
import { matchCodeListFormatting } from './matchCodeListFormatting';
import type { NormalizeFieldError, NormalizeRecordResult } from './NormalizeValuesResult';

/**
 * Failure message for an array value that has an empty or missing item. Parsing and normalization both report an
 * empty array item with this message.
 */
export const INVALID_ARRAY_ITEM_MESSAGE = 'One or more values in array could not be converted.';

/**
 * Removes whitespace from the start and end of a string value.
 */
export const trimStringValue = (value: string): string => value.trim();

/**
 * Trims a single string value, then replaces it with the matching codeList value of the field when one exists.
 * Returns an empty string when the value has no content after trimming.
 */
const normalizeStringValue = (value: string, fieldDefinition: SchemaField): string => {
	const trimmedValue = trimStringValue(value);
	if (trimmedValue === '') {
		return trimmedValue;
	}
	return matchCodeListFormatting(trimmedValue, fieldDefinition);
};

const isStringArray = (items: unknown[]): items is string[] => items.every((item) => typeof item === 'string');

/**
 * Normalize a typed field value without converting its type. Normalization cleans up string values so that equal
 * values are stored with the same formatting.
 *
 * A string value, or each item of an array of strings, is:
 * - trimmed of whitespace at its start and end
 * - replaced by the matching codeList value of the field, when the field is a string field with a codeList
 *   restriction. Matching is case insensitive and includes codeLists inside conditional restrictions.
 *
 * Returned values:
 * - An empty or whitespace only string becomes `undefined` for a single value field, and `[]` for an array field.
 * - Numbers, booleans, arrays of numbers or booleans, empty arrays, and `undefined` are returned unchanged.
 * - Values are not converted to the type of the field: a string given for a number field stays a string, and a string
 *   given for an array field, or an array given for a single value field, is normalized as described above but keeps
 *   its shape. Arrays that mix strings with other types are returned unchanged.
 *
 * Failure cases:
 * - An array that contains an `undefined` item, or a string item that is empty or only whitespace, fails because an
 *   array cannot hold a missing value. This is the same failure that parsing returns for an array with an empty item.
 *
 * @example
 * // Given a string field `fieldWithCodeList` that has a codeList restriction `["Apple", "Banana"]`
 * const result = normalizeFieldValue('  banana ', fieldWithCodeList);
 * // result is a success with data `Banana`
 */
export function normalizeFieldValue(value: DataRecordValue, fieldDefinition: SchemaField): Result<DataRecordValue> {
	if (typeof value === 'string') {
		const normalizedValue = normalizeStringValue(value, fieldDefinition);
		if (normalizedValue === '') {
			// Empty values are treated as no value
			return success(fieldDefinition.isArray ? [] : undefined);
		}
		return success(normalizedValue);
	}

	if (Array.isArray(value)) {
		// Typed data from an external source, such as a JSON request body, can hold `undefined` items even though the
		// array types do not allow them, so items are checked as `unknown`. `includes` also finds empty slots.
		const items: unknown[] = value;
		if (items.includes(undefined)) {
			return failure(INVALID_ARRAY_ITEM_MESSAGE);
		}
		if (!isStringArray(items)) {
			// Number and boolean arrays have nothing to normalize. Arrays mixing value types are left for validation to report.
			return success(value);
		}
		const normalizedItems = items.map((item) => normalizeStringValue(item, fieldDefinition));
		if (normalizedItems.includes('')) {
			return failure(INVALID_ARRAY_ITEM_MESSAGE);
		}
		return success(normalizedItems);
	}

	return success(value);
}

/**
 * Normalize the typed values of every field in a record using the field definitions from the schema. Each field value
 * is normalized as described for `normalizeFieldValue`, without converting its type.
 *
 * Fields in the record that are not defined in the schema are returned unchanged and do not produce an error.
 *
 * Returned values:
 * - Success: the record with all field values normalized.
 * - Failure: the record with every field that could be normalized updated and the original value kept for every field
 *   that could not, plus an `INVALID_VALUE_TYPE` error for each of those fields.
 *
 * Failure cases:
 * - A field value is an array that contains an `undefined` item, or a string item that is empty or only whitespace.
 */
export function normalizeRecordValues(record: DataRecord, schema: Schema): NormalizeRecordResult {
	const errors: NormalizeFieldError[] = [];
	const output: DataRecord = {};

	for (const [fieldName, value] of Object.entries(record)) {
		const fieldDefinition = schema.fields.find((field) => field.name === fieldName);
		if (!fieldDefinition) {
			// Unrecognized fields are reported by validation, so they are kept here without changes.
			output[fieldName] = value;
			continue;
		}

		const normalizeResult = normalizeFieldValue(value, fieldDefinition);
		if (normalizeResult.success) {
			output[fieldName] = normalizeResult.data;
		} else {
			errors.push({
				reason: 'INVALID_VALUE_TYPE',
				fieldName,
				fieldValue: value,
				isArray: !!fieldDefinition.isArray,
				valueType: fieldDefinition.valueType,
			});
			// keep the original value for the field since it could not be normalized
			output[fieldName] = value;
		}
	}

	if (errors.length) {
		return failWith(`Errors were found while normalizing record data.`, {
			record: output,
			errors,
		});
	}
	return success({ record: output });
}
