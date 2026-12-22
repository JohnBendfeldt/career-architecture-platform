using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace CareerPlatform.Api.Services;

public interface IJwtSigningKeyProvider
{
    SymmetricSecurityKey SigningKey { get; }
}

/// <summary>
/// Resolves and validates the HMAC-SHA256 JWT signing key.
/// Rejects missing, short, weak, or low-entropy secrets outside Development/Testing,
/// and generates a single process-scoped ephemeral cryptographic random key in
/// Development/Testing when no explicit secret is configured.
/// </summary>
public sealed class JwtSigningKeyProvider : IJwtSigningKeyProvider
{
    private const int MinSecretBytes = 32;
    private const int MinDistinctChars = 12;

    private static readonly string[] WeakSecretPatterns =
    {
        "supersecret",
        "demo",
        "placeholder",
        "your-secret",
        "change-this",
        "replace-with",
        "test-secret",
        "${"
    };

    private static readonly Lazy<string> EphemeralDevelopmentSecret = new(() =>
        Convert.ToHexString(RandomNumberGenerator.GetBytes(MinSecretBytes)));

    public SymmetricSecurityKey SigningKey { get; }

    public JwtSigningKeyProvider(IConfiguration config, IHostEnvironment env)
    {
        var secret = ResolveAndValidateSecret(config, env);
        SigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
    }

    public static string ResolveAndValidateSecret(IConfiguration config, IHostEnvironment env)
    {
        var configuredSecret = config["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(configuredSecret))
        {
            configuredSecret = config["Jwt:Key"];
        }

        var isDevOrTesting = env.IsDevelopment() || env.IsEnvironment("Testing");

        if (string.IsNullOrWhiteSpace(configuredSecret))
        {
            if (!isDevOrTesting)
            {
                throw new InvalidOperationException(
                    "Jwt:Secret (or Jwt:Key) must be configured in non-Development environments.");
            }

            return EphemeralDevelopmentSecret.Value;
        }

        if (Encoding.UTF8.GetByteCount(configuredSecret) < MinSecretBytes)
        {
            throw new InvalidOperationException(
                "Jwt:Secret must be at least 32 bytes (256 bits) for HMAC-SHA256.");
        }

        if (!isDevOrTesting)
        {
            if (WeakSecretPatterns.Any(pattern =>
                    configuredSecret.Contains(pattern, StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException(
                    "Jwt:Secret appears to contain a weak or placeholder value. " +
                    "Configure a strong, randomly generated secret in production.");
            }

            if (configuredSecret.Distinct().Count() < MinDistinctChars)
            {
                throw new InvalidOperationException(
                    $"Jwt:Secret must contain at least {MinDistinctChars} distinct characters in production.");
            }
        }

        return configuredSecret;
    }
}
