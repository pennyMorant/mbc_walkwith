import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/ai/ai_locale.dart';
import 'package:mbc_walkwith/core/ai/ai_request_contract.dart';
import 'package:mbc_walkwith/core/ai/member_ai_study_response.dart';

void main() {
  test('parses the member AI response contract', () {
    final response = MemberAiStudyResponse.fromEnvelope(
      _validEnvelope,
      expectedTask: 'bible_study_help',
    );

    expect(response.task, 'bible_study_help');
    expect(response.markdown, '## Study help');
    expect(response.safetyNotice, 'Study help does not replace pastoral care.');
  });

  test('an answer from a provider the App does not know still shows', () {
    // The App shows only the Markdown and the safety notice; a provider,
    // model, usage or latency the backend adds or changes must not fail it.
    final response = MemberAiStudyResponse.fromEnvelope({
      'data': {
        ..._validData,
        'provider': 'synthetic_future_provider',
        'model': 42,
        'usage': {'inputTokens': -1, 'cachedTokens': 3},
        'latencyMs': null,
      },
    }, expectedTask: 'bible_study_help');

    expect(response.markdown, '## Study help');

    final withoutMetadata = Map<String, Object?>.of(_validData)
      ..remove('provider')
      ..remove('model')
      ..remove('usage')
      ..remove('latencyMs');
    expect(
      MemberAiStudyResponse.fromEnvelope({
        'data': withoutMetadata,
      }, expectedTask: 'bible_study_help').safetyNotice,
      'Study help does not replace pastoral care.',
    );
  });

  test('rejects a mismatched task and the fields the App shows', () {
    expect(
      () => MemberAiStudyResponse.fromEnvelope(
        _validEnvelope,
        expectedTask: 'sermon_qa',
      ),
      throwsA(isA<FormatException>()),
    );
    for (final field in ['task', 'markdown', 'safetyNotice']) {
      for (final value in <Object?>[null, '  ', 7]) {
        expect(
          () => MemberAiStudyResponse.fromEnvelope({
            'data': {..._validData, field: value},
          }, expectedTask: 'bible_study_help'),
          throwsA(isA<FormatException>()),
          reason: '$field: $value',
        );
      }
    }
    expect(
      () => MemberAiStudyResponse.fromEnvelope({
        'data': 'not an object',
      }, expectedTask: 'bible_study_help'),
      throwsA(isA<FormatException>()),
    );
  });

  test('maps supported app locales to the backend AI contract', () {
    expect(aiLocaleFor(const Locale('en', 'US')), 'en');
    expect(aiLocaleFor(const Locale('es', 'MX')), 'es');
    expect(
      aiLocaleFor(const Locale.fromSubtags(languageCode: 'zh')),
      'zh-Hans',
    );
    expect(
      aiLocaleFor(
        const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
      ),
      'zh-Hant',
    );
  });

  test('bounds provider text without splitting a surrogate pair', () {
    final value = List.filled(60, '😀').join();
    final bounded = boundedAiText(value, maxLength: 40);

    expect(bounded.length, lessThanOrEqualTo(40));
    expect(bounded, endsWith('[Context excerpt truncated]'));
    expect(bounded.runes, isNot(contains(0xFFFD)));
  });

  test('rejects empty AI questions and those longer than the contract', () {
    expect(() => validatedAiQuestion('   '), throwsFormatException);
    // zod counts UTF-16 code units: each 🙏 is two.
    expect(
      () => validatedAiQuestion('🙏' * 501),
      throwsA(
        isA<RequestTextTooLong>().having((error) => error.max, 'max', 1000),
      ),
    );
    expect(validatedAiQuestion(' ${'🙏' * 500} '), '🙏' * 500);
  });

  test('validates locale and resource identity before transport', () {
    expect(validatedAiLocale('zh-Hant'), 'zh-Hant');
    expect(() => validatedAiLocale('fr'), throwsFormatException);
    expect(validatedAiResourceId(' sermon-1 '), 'sermon-1');
    expect(() => validatedAiResourceId(' '), throwsFormatException);
    expect(
      () => validatedAiResourceId(
        List.filled(aiResourceIdMaxLength + 1, 'x').join(),
      ),
      throwsFormatException,
    );
  });
}

const _validEnvelope = {'data': _validData};

const _validData = {
  'task': 'bible_study_help',
  'markdown': '## Study help',
  'provider': 'openai',
  'model': 'test-model',
  'safetyNotice': 'Study help does not replace pastoral care.',
  'usage': {'inputTokens': 7, 'outputTokens': 5, 'totalTokens': 12},
  'latencyMs': 42,
};
