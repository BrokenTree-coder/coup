function toUserDto(user) {
    if (!user) return null;
    return {
        login: user.login,
        role: user.role
    };
}

module.exports = { toUserDto };
