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

import type { RestrictionTestInvalidArrayItem } from '../validateField/FieldRestrictionTest';
import type { FieldDetails } from '../validateRecord';
import type { SchemaRecordError, SchemaValidationRecordErrorDetails } from '../validateSchema';

export type DictionaryValidationErrorBase = {
	schemaName: string;
};

export type DictionaryValidationErrorUnrecognizedSchema = DictionaryValidationErrorBase & {
	reason: 'UNRECOGNIZED_SCHEMA';
};

/**
 * A record failed a foreignKey restriction: the value in local field `fieldName` has no match in the foreign schema's field.
 *
 * When the local field is an array, `fieldValue` is the full array and `invalidItems` lists each array item that has no
 * match in the foreign field, with its position in the array. `invalidItems` is omitted for non-array fields.
 */
export type DictionaryValidationErrorRecordForeignKey = FieldDetails & {
	reason: 'INVALID_BY_FOREIGNKEY';
	foreignSchema: {
		schemaName: string;
		fieldName: string;
	};
	invalidItems?: Array<RestrictionTestInvalidArrayItem>;
};

export type DictionaryValidationRecordErrorDetails =
	| SchemaValidationRecordErrorDetails
	| DictionaryValidationErrorRecordForeignKey;

export type DictionaryValidationErrorInvalidRecords = DictionaryValidationErrorBase & {
	reason: 'INVALID_RECORDS';
	invalidRecords: SchemaRecordError<DictionaryValidationRecordErrorDetails>[];
};

export type DictionaryValidationError =
	| DictionaryValidationErrorUnrecognizedSchema
	| DictionaryValidationErrorInvalidRecords;
