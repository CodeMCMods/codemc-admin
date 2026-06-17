package codemc.admin.api;

public final class AdminApiException extends RuntimeException {
    private final int statusCode;

    public AdminApiException(int statusCode, String message) {
        super(message);
        this.statusCode = statusCode;
    }

    public int statusCode() {
        return statusCode;
    }
}
